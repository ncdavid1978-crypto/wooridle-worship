-- ============================================================================
-- Wooridle Worship — Supabase Production Schema (Auth + Teams + Contis + Shares)
-- Supabase Dashboard > SQL Editor 에 전체 복사해서 [Run] 하시면 바로 설정됩니다.
-- ============================================================================

-- 1. User Profiles (synced automatically with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    lower(new.email)
  )
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Worship Teams
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  church text not null default '',
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'member' check (role in ('leader', 'member')),
  instrument text not null default '팀원',
  status text not null default 'pending' check (status in ('approved', 'pending')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

alter table public.teams enable row level security;
alter table public.team_members enable row level security;

create or replace function public.is_team_member(p_team_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_team_owner(p_team_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.teams
    where id = p_team_id and owner_id = auth.uid()
  );
$$;

drop policy if exists "Members can view their teams" on public.teams;
create policy "Members can view their teams"
  on public.teams for select
  using (owner_id = auth.uid() or public.is_team_member(id));

drop policy if exists "Authenticated users can create teams" on public.teams;
create policy "Authenticated users can create teams"
  on public.teams for insert
  with check (auth.uid() = owner_id);

drop policy if exists "Team owners can update teams" on public.teams;
create policy "Team owners can update teams"
  on public.teams for update
  using (owner_id = auth.uid());

drop policy if exists "Members can view team roster" on public.team_members;
create policy "Members can view team roster"
  on public.team_members for select
  using (user_id = auth.uid() or public.is_team_member(team_id) or public.is_team_owner(team_id));

drop policy if exists "Owners can insert self as leader" on public.team_members;
create policy "Owners can insert self as leader"
  on public.team_members for insert
  with check (user_id = auth.uid() and public.is_team_owner(team_id));

drop policy if exists "Owners can update member status" on public.team_members;
create policy "Owners can update member status"
  on public.team_members for update
  using (public.is_team_owner(team_id));

drop policy if exists "Owners can remove members" on public.team_members;
create policy "Owners can remove members"
  on public.team_members for delete
  using (public.is_team_owner(team_id) or user_id = auth.uid());

-- Secure RPC: Join team by invite code
create or replace function public.join_team_by_code(p_invite_code text, p_instrument text default '팀원')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_team public.teams%rowtype;
  v_profile public.profiles%rowtype;
  v_existing public.team_members%rowtype;
  v_status text := 'pending';
begin
  if v_uid is null then
    raise exception '팀에 가입 신청하려면 먼저 로그인해 주세요.';
  end if;

  select * into v_team
  from public.teams
  where upper(invite_code) = upper(trim(coalesce(p_invite_code, '')))
  limit 1;

  if v_team.id is null then
    raise exception '초대 코드에 해당하는 찬양팀을 찾을 수 없습니다.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;

  select * into v_existing
  from public.team_members
  where team_id = v_team.id and user_id = v_uid;

  if v_existing.user_id is not null then
    v_status := v_existing.status;
  else
    insert into public.team_members (team_id, user_id, name, email, role, instrument, status)
    values (
      v_team.id,
      v_uid,
      coalesce(v_profile.name, '팀원'),
      coalesce(v_profile.email, ''),
      'member',
      coalesce(nullif(trim(p_instrument), ''), '팀원'),
      'pending'
    );
    v_status := 'pending';
  end if;

  return jsonb_build_object(
    'teamId', v_team.id,
    'teamName', v_team.name,
    'status', v_status
  );
end;
$$;

-- 3. User & Team Worship Contis (Real-time Cloud Sync across devices & approved team members)
create table if not exists public.contis (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  title text not null,
  date text not null default '',
  leader text not null default '',
  theme text not null default '',
  notes text not null default '',
  songs jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.contis add column if not exists team_id uuid references public.teams(id) on delete set null;

alter table public.contis enable row level security;

create or replace function public.is_approved_team_member(p_team_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = auth.uid() and status = 'approved'
  );
$$;

drop policy if exists "Owners manage own contis" on public.contis;
create policy "Owners manage own contis"
  on public.contis for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Approved team members can view team contis" on public.contis;
create policy "Approved team members can view team contis"
  on public.contis for select
  using (
    auth.uid() = owner_id
    or (team_id is not null and public.is_approved_team_member(team_id))
  );

-- 4. Shared Contis (PIN / Team / Hybrid / Public access)
create table if not exists public.shared_contis (
  id text primary key,
  owner_id uuid references auth.users(id) on delete set null,
  team_id uuid references public.teams(id) on delete set null,
  team_name text not null default '',
  access_mode text not null default 'pin' check (access_mode in ('public', 'pin', 'team', 'hybrid')),
  pin text,
  expires_at timestamptz,
  conti jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.shared_contis enable row level security;

drop policy if exists "Anyone signed in or anon can publish share" on public.shared_contis;
create policy "Anyone signed in or anon can publish share"
  on public.shared_contis for insert
  with check (owner_id is null or owner_id = auth.uid());

drop policy if exists "Owners can view own shares" on public.shared_contis;
create policy "Owners can view own shares"
  on public.shared_contis for select
  using (owner_id = auth.uid());

drop policy if exists "Owners can update own shares" on public.shared_contis;
create policy "Owners can update own shares"
  on public.shared_contis for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Secure RPC: Fetch shared conti with PIN / Team / Expiry enforcement
create or replace function public.get_shared_conti(p_share_id text, p_pin text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rec public.shared_contis%rowtype;
  v_expired boolean;
  v_authorized boolean := false;
  v_unlocked_by text := '';
  v_pending boolean := false;
  v_meta jsonb;
begin
  select * into v_rec
  from public.shared_contis
  where id = p_share_id;

  if v_rec.id is null then
    raise exception '공유된 콘티를 찾을 수 없거나 삭제되었습니다.';
  end if;

  v_expired := (v_rec.expires_at is not null and v_rec.expires_at < now());

  v_meta := jsonb_build_object(
    'id', v_rec.id,
    'title', coalesce(v_rec.conti->>'title', '찬양 콘티'),
    'date', coalesce(v_rec.conti->>'date', ''),
    'leader', coalesce(v_rec.conti->>'leader', ''),
    'songCount', jsonb_array_length(coalesce(v_rec.conti->'songs', '[]'::jsonb)),
    'accessMode', v_rec.access_mode,
    'teamId', v_rec.team_id,
    'teamName', v_rec.team_name,
    'expiresAt', v_rec.expires_at,
    'expired', v_expired
  );

  if v_expired then
    return jsonb_build_object(
      'authorized', false,
      'locked', true,
      'reason', 'expired',
      'meta', v_meta
    );
  end if;

  if v_rec.access_mode = 'public' then
    v_authorized := true;
    v_unlocked_by := 'public';
  else
    if v_uid is not null then
      if v_rec.owner_id is not null and v_rec.owner_id = v_uid then
        v_authorized := true;
        v_unlocked_by := 'leader';
      elsif v_rec.team_id is not null then
        if exists (
          select 1 from public.team_members
          where team_id = v_rec.team_id and user_id = v_uid and status = 'approved'
        ) then
          v_authorized := true;
          v_unlocked_by := 'team';
        elsif exists (
          select 1 from public.team_members
          where team_id = v_rec.team_id and user_id = v_uid and status = 'pending'
        ) then
          v_pending := true;
        end if;
      end if;
    end if;

    if not v_authorized and v_rec.access_mode in ('pin', 'hybrid') and v_rec.pin is not null then
      if trim(coalesce(p_pin, '')) = trim(v_rec.pin) then
        v_authorized := true;
        v_unlocked_by := 'pin';
      end if;
    end if;
  end if;

  if not v_authorized then
    return jsonb_build_object(
      'authorized', false,
      'locked', true,
      'wrongPin', (trim(coalesce(p_pin, '')) <> ''),
      'pendingTeam', v_pending,
      'meta', v_meta
    );
  end if;

  return jsonb_build_object(
    'authorized', true,
    'locked', false,
    'unlockedBy', v_unlocked_by,
    'meta', v_meta,
    'conti', v_rec.conti
  );
end;
$$;

grant execute on function public.join_team_by_code(text, text) to authenticated;
grant execute on function public.get_shared_conti(text, text) to anon, authenticated;

-- 5. Secure RPC: Find masked email (ID) by registered name (never exposes raw email)
create or replace function public.find_masked_email_by_name(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := lower(trim(coalesce(p_name, '')));
  v_results jsonb := '[]'::jsonb;
begin
  if char_length(v_clean) < 2 then
    return '[]'::jsonb;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'maskedEmail',
        case
          when position('@' in p.email) > 1 then
            (
              case
                when char_length(split_part(p.email, '@', 1)) <= 2 then
                  left(split_part(p.email, '@', 1), 1) || '***'
                else
                  left(split_part(p.email, '@', 1), 2) || repeat('*', greatest(3, char_length(split_part(p.email, '@', 1)) - 2))
              end
            ) || '@' || split_part(p.email, '@', 2)
          else '***'
        end,
        'createdAt', p.created_at
      )
      order by p.created_at desc
    ),
    '[]'::jsonb
  )
  into v_results
  from (
    select email, created_at
    from public.profiles
    where lower(trim(name)) = v_clean
    order by created_at desc
    limit 5
  ) p;

  return v_results;
end;
$$;

grant execute on function public.find_masked_email_by_name(text) to anon, authenticated;

-- 6. Secure RPCs: Allow approved team members to share sheet annotations ONLY (cannot add/delete/reorder songs)
create or replace function public.save_shared_song_annotations(
  p_conti_id text,
  p_song_id text,
  p_shared_annotations jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_conti public.contis%rowtype;
  v_now timestamptz := now();
  v_clean_shared jsonb := coalesce(p_shared_annotations, '{"strokes":[],"stamps":[],"texts":[]}'::jsonb);
  v_updated_songs jsonb;
  v_found boolean := false;
begin
  if v_uid is null then
    raise exception '공유 노트를 저장하려면 먼저 로그인해 주세요.';
  end if;

  select * into v_conti from public.contis where id = p_conti_id;
  if v_conti.id is null then
    raise exception '대상 콘티를 찾을 수 없습니다.';
  end if;

  if v_conti.owner_id <> v_uid then
    if v_conti.team_id is null or not public.is_approved_team_member(v_conti.team_id) then
      raise exception '승인된 찬양팀 멤버만 이 콘티에 공유 노트를 남길 수 있습니다.';
    end if;
  end if;

  select exists (
    select 1 from jsonb_array_elements(coalesce(v_conti.songs, '[]'::jsonb)) as elem
    where elem->>'id' = p_song_id
  ) into v_found;

  if not v_found then
    raise exception '대상 악보를 찾을 수 없습니다.';
  end if;

  select coalesce(
    jsonb_agg(
      case
        when elem->>'id' = p_song_id then
          jsonb_set(
            elem,
            '{annotations}',
            jsonb_build_object(
              'shared', v_clean_shared,
              'personal', '{"strokes":[],"stamps":[],"texts":[]}'::jsonb
            ),
            true
          )
        else elem
      end
      order by ord
    ),
    '[]'::jsonb
  )
  into v_updated_songs
  from jsonb_array_elements(coalesce(v_conti.songs, '[]'::jsonb)) with ordinality as t(elem, ord);

  update public.contis
    set songs = v_updated_songs,
        updated_at = v_now
    where id = p_conti_id;

  -- Also keep any published shared viewer links for this conti live-synced
  update public.shared_contis
    set conti = jsonb_set(conti, '{songs}', v_updated_songs, true)
    where conti->>'id' = p_conti_id;

  return jsonb_build_object('ok', true, 'updatedAt', v_now);
end;
$$;

create or replace function public.save_shared_link_annotations(
  p_share_id text,
  p_song_id text,
  p_shared_annotations jsonb,
  p_pin text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rec public.shared_contis%rowtype;
  v_authorized boolean := false;
  v_clean_shared jsonb := coalesce(p_shared_annotations, '{"strokes":[],"stamps":[],"texts":[]}'::jsonb);
  v_updated_songs jsonb;
  v_updated_conti jsonb;
  v_conti_id text;
  v_now timestamptz := now();
begin
  select * into v_rec from public.shared_contis where id = p_share_id;
  if v_rec.id is null then
    raise exception '공유된 콘티를 찾을 수 없습니다.';
  end if;

  if v_rec.expires_at is not null and v_rec.expires_at < v_now then
    raise exception '공유 링크 유효기간이 만료되었습니다.';
  end if;

  if v_rec.access_mode = 'public' then
    v_authorized := true;
  else
    if v_uid is not null then
      if v_rec.owner_id is not null and v_rec.owner_id = v_uid then
        v_authorized := true;
      elsif v_rec.team_id is not null and public.is_approved_team_member(v_rec.team_id) then
        v_authorized := true;
      end if;
    end if;
    if not v_authorized and v_rec.access_mode in ('pin', 'hybrid') and v_rec.pin is not null then
      if trim(coalesce(p_pin, '')) = trim(v_rec.pin) then
        v_authorized := true;
      end if;
    end if;
  end if;

  if not v_authorized then
    raise exception '이 공유 악보에 노트를 공유할 권한이 없습니다.';
  end if;

  select coalesce(
    jsonb_agg(
      case
        when elem->>'id' = p_song_id then
          jsonb_set(
            elem,
            '{annotations}',
            jsonb_build_object(
              'shared', v_clean_shared,
              'personal', '{"strokes":[],"stamps":[],"texts":[]}'::jsonb
            ),
            true
          )
        else elem
      end
      order by ord
    ),
    '[]'::jsonb
  )
  into v_updated_songs
  from jsonb_array_elements(coalesce(v_rec.conti->'songs', '[]'::jsonb)) with ordinality as t(elem, ord);

  v_updated_conti := jsonb_set(v_rec.conti, '{songs}', v_updated_songs, true);

  update public.shared_contis
    set conti = v_updated_conti
    where id = p_share_id;

  -- Propagate back to master conti row if present so Editor Studio & all team members see it
  v_conti_id := v_rec.conti->>'id';
  if v_conti_id is not null then
    update public.contis
      set songs = v_updated_songs,
          updated_at = v_now
      where id = v_conti_id
        and (
          owner_id = v_uid
          or (team_id is not null and v_uid is not null and public.is_approved_team_member(team_id))
          or (v_rec.owner_id is not null and owner_id = v_rec.owner_id)
        );
  end if;

  return jsonb_build_object('ok', true, 'updatedAt', v_now, 'conti', v_updated_conti);
end;
$$;

grant execute on function public.save_shared_song_annotations(text, text, jsonb) to authenticated;
grant execute on function public.save_shared_link_annotations(text, text, jsonb, text) to anon, authenticated;

-- 7. Enable Supabase Realtime instant push on contis, teams, team_members, and shared_contis
do $$
begin
  begin
    alter publication supabase_realtime add table public.contis;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.team_members;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.teams;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.shared_contis;
  exception when others then null;
  end;
end $$;




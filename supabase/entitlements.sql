-- 워십북 (Worship-Book) 3일 무료 체험 · 평생 소장(₩10,000 / $9) · 라이선스 코드 DB 스키마
-- Supabase Dashboard → SQL Editor에 그대로 붙여넣어 실행하세요.

create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan_type text not null default 'trial' check (plan_type in ('trial', 'annual', 'lifetime')),
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '3 days'),
  paid_at timestamptz,
  paid_ends_at timestamptz,
  provider text, -- 'paddle' | 'dodo' | 'portone' | 'license_code' | 'gift' | 'owner'
  order_id text,
  updated_at timestamptz not null default now()
);

-- 기존 테이블에 안전하게 컬럼/제약 추가 (이미 실행한 경우에도 에러 없이 통과)
alter table public.user_entitlements add column if not exists paid_ends_at timestamptz;
alter table public.user_entitlements drop constraint if exists user_entitlements_plan_type_check;
alter table public.user_entitlements add constraint user_entitlements_plan_type_check check (plan_type in ('trial', 'annual', 'lifetime'));

alter table public.user_entitlements enable row level security;

-- 본인 권한 정보만 조회 가능 (수정·결제 확정은 서버 Webhook 또는 RPC로만 처리)
drop policy if exists "Users read own entitlement" on public.user_entitlements;
create policy "Users read own entitlement"
  on public.user_entitlements for select
  using (auth.uid() = user_id);

-- 일회성 라이선스 코드 테이블 (교회 단체 구매, 수동 발급, 스토어 코드 등)
create table if not exists public.license_codes (
  code text primary key,
  note text,
  max_uses integer not null default 1,
  used_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  redeemed_by uuid references auth.users (id),
  redeemed_at timestamptz
);

alter table public.license_codes enable row level security;
-- 클라이언트는 license_codes를 직접 조회/수정할 수 없고 redeem_license_code() RPC로만 검증

-- 회원가입 시 3일 무료 체험 자동 생성 트리거
create or replace function public.handle_new_user_entitlement()
returns trigger language plpgsql security definer as $$
begin
  insert into public.user_entitlements (user_id, plan_type, trial_started_at, trial_ends_at)
  values (new.id, 'trial', now(), now() + interval '3 days')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_entitlement on auth.users;
create trigger on_auth_user_created_entitlement
  after insert on auth.users
  for each row execute procedure public.handle_new_user_entitlement();

-- 안전한 라이선스 코드 등록 RPC
create or replace function public.redeem_license_code(input_code text)
returns jsonb language plpgsql security definer as $$
declare
  uid uuid := auth.uid();
  cleaned text := upper(regexp_replace(coalesce(input_code, ''), '\s+', '', 'g'));
  row_rec public.license_codes%rowtype;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'error', '로그인이 필요합니다.');
  end if;

  select * into row_rec
  from public.license_codes
  where code = cleaned
  for update;

  if not found or not row_rec.is_active then
    return jsonb_build_object('ok', false, 'error', '유효하지 않은 이용 코드입니다.');
  end if;

  if row_rec.used_count >= row_rec.max_uses then
    return jsonb_build_object('ok', false, 'error', '이미 사용 완료된 이용 코드입니다.');
  end if;

  update public.license_codes
  set used_count = used_count + 1,
      redeemed_by = uid,
      redeemed_at = now()
  where code = cleaned;

  insert into public.user_entitlements (user_id, plan_type, paid_at, provider, order_id, updated_at)
  values (uid, 'lifetime', now(), 'license_code', cleaned, now())
  on conflict (user_id) do update
    set plan_type = 'lifetime',
        paid_at = now(),
        provider = 'license_code',
        order_id = cleaned,
        updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

-- ==================== 관리자 전용 RPC (ncdavid1978@gmail.com 본인만 실행 가능) ====================

create or replace function public.is_worshipbook_admin()
returns boolean language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'ncdavid1978@gmail.com';
$$;

-- 회원 목록 + 이용 코드 목록 조회
create or replace function public.admin_list_overview()
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  users_json jsonb;
  codes_json jsonb;
begin
  if not public.is_worshipbook_admin() then
    return jsonb_build_object('ok', false, 'error', '관리자 권한이 없습니다.');
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc), '[]'::jsonb)
  into users_json
  from (
    select
      u.id as user_id,
      u.email,
      coalesce(u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'full_name', '') as name,
      u.created_at,
      coalesce(e.plan_type, 'trial') as plan_type,
      coalesce(e.trial_ends_at, u.created_at + interval '3 days') as trial_ends_at,
      e.paid_at,
      e.provider,
      e.order_id
    from auth.users u
    left join public.user_entitlements e on e.user_id = u.id
    order by u.created_at desc
    limit 200
  ) t;

  select coalesce(jsonb_agg(row_to_json(c) order by c.created_at desc), '[]'::jsonb)
  into codes_json
  from (
    select code, note, max_uses, used_count, is_active, created_at
    from public.license_codes
    order by created_at desc
    limit 200
  ) c;

  return jsonb_build_object('ok', true, 'users', users_json, 'codes', codes_json);
end;
$$;

-- 특정 이메일 계정에 평생 무료 부여 또는 해제
create or replace function public.admin_set_user_plan(target_email text, new_plan text)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  cleaned_email text := lower(trim(coalesce(target_email, '')));
  cleaned_plan text := lower(trim(coalesce(new_plan, '')));
  target_uid uuid;
begin
  if not public.is_worshipbook_admin() then
    return jsonb_build_object('ok', false, 'error', '관리자 권한이 없습니다.');
  end if;

  if cleaned_plan not in ('trial', 'lifetime') then
    return jsonb_build_object('ok', false, 'error', '올바르지 않은 권한 값입니다.');
  end if;

  select id into target_uid
  from auth.users
  where lower(email) = cleaned_email
  limit 1;

  if target_uid is null then
    return jsonb_build_object('ok', false, 'error', '해당 이메일로 가입된 계정을 찾을 수 없습니다.');
  end if;

  if cleaned_plan = 'lifetime' then
    insert into public.user_entitlements (user_id, plan_type, paid_at, provider, updated_at)
    values (target_uid, 'lifetime', now(), 'gift', now())
    on conflict (user_id) do update
      set plan_type = 'lifetime',
          paid_at = now(),
          provider = 'gift',
          updated_at = now();
  else
    insert into public.user_entitlements (user_id, plan_type, paid_at, provider, updated_at)
    values (target_uid, 'trial', null, null, now())
    on conflict (user_id) do update
      set plan_type = 'trial',
          paid_at = null,
          provider = null,
          updated_at = now();
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- 이용 코드 생성
create or replace function public.admin_create_license_code(
  input_code text,
  input_note text default '',
  input_max_uses integer default 1
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cleaned text := upper(regexp_replace(coalesce(input_code, ''), '\s+', '', 'g'));
begin
  if not public.is_worshipbook_admin() then
    return jsonb_build_object('ok', false, 'error', '관리자 권한이 없습니다.');
  end if;

  if length(cleaned) < 4 then
    return jsonb_build_object('ok', false, 'error', '코드는 4자 이상이어야 합니다.');
  end if;

  insert into public.license_codes (code, note, max_uses, is_active)
  values (cleaned, coalesce(input_note, ''), greatest(1, least(500, coalesce(input_max_uses, 1))), true);

  return jsonb_build_object('ok', true, 'code', cleaned);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', '이미 존재하는 이용 코드입니다.');
end;
$$;

-- 이용 코드 활성/비활성 전환
create or replace function public.admin_toggle_license_code(input_code text, input_active boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_worshipbook_admin() then
    return jsonb_build_object('ok', false, 'error', '관리자 권한이 없습니다.');
  end if;

  update public.license_codes
  set is_active = coalesce(input_active, false)
  where code = upper(trim(coalesce(input_code, '')));

  return jsonb_build_object('ok', true);
end;
$$;

-- 예시 코드 발급 (원하실 때 직접 실행)
-- insert into public.license_codes (code, note, max_uses) values ('WB-DEMO-2026', '초기 후기 이벤트', 1);


-- Migration: Team Pass (10 seats · 1 year) license code support + 7-day (1 week) free trial
-- Idempotent standalone SQL — Supabase Dashboard → SQL Editor에 그대로 붙여넣어 1회 실행하세요.

-- 1) 7일(1주일) 무료 체험 기본값 및 신규 가입 트리거 갱신
alter table public.user_entitlements
  add column if not exists paid_ends_at timestamptz;

alter table public.user_entitlements
  alter column trial_ends_at set default (now() + interval '7 days');

alter table public.user_entitlements
  drop constraint if exists user_entitlements_plan_type_check;

alter table public.user_entitlements
  add constraint user_entitlements_plan_type_check check (plan_type in ('trial', 'annual', 'lifetime'));

create or replace function public.handle_new_user_entitlement()
returns trigger language plpgsql security definer as $$
begin
  insert into public.user_entitlements (user_id, plan_type, trial_started_at, trial_ends_at)
  values (new.id, 'trial', now(), now() + interval '7 days')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_entitlement on auth.users;
create trigger on_auth_user_created_entitlement
  after insert on auth.users
  for each row execute procedure public.handle_new_user_entitlement();

-- 2) license_codes 팀 요금제 컬럼 및 멱등 order_id 부분 유니크 인덱스 추가
alter table public.license_codes add column if not exists owner_id uuid;
alter table public.license_codes add column if not exists order_id text;
alter table public.license_codes add column if not exists plan_grant text default 'lifetime';
alter table public.license_codes add column if not exists grant_days integer;
alter table public.license_codes add column if not exists expires_at timestamptz;

create unique index if not exists license_codes_order_id_key
  on public.license_codes (order_id)
  where order_id is not null;

alter table public.license_codes enable row level security;

drop policy if exists "Users read own issued license codes" on public.license_codes;
create policy "Users read own issued license codes"
  on public.license_codes for select
  using (auth.uid() = owner_id);

-- 3) 사용자별 코드 중복 등록 방지 테이블 + RLS
create table if not exists public.license_code_redemptions (
  code text not null references public.license_codes (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (code, user_id)
);

alter table public.license_code_redemptions enable row level security;

drop policy if exists "Users read own code redemptions" on public.license_code_redemptions;
create policy "Users read own code redemptions"
  on public.license_code_redemptions for select
  using (auth.uid() = user_id);

-- 4) redeem_license_code RPC 갱신 (중복 방지 · 만료 검증 · annual/lifetime 분기 · lifetime 보존)
create or replace function public.redeem_license_code(input_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  cleaned text := upper(regexp_replace(coalesce(input_code, ''), '\s+', '', 'g'));
  row_rec public.license_codes%rowtype;
  existing_ent public.user_entitlements%rowtype;
  grant_plan text;
  days_to_add integer;
  base_ts timestamptz;
  new_end_ts timestamptz;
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

  if row_rec.expires_at is not null and row_rec.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', '만료된 이용 코드입니다.');
  end if;

  if exists (
    select 1
    from public.license_code_redemptions
    where code = cleaned
      and user_id = uid
  ) then
    return jsonb_build_object('ok', false, 'error', '이미 등록한 이용 코드입니다.');
  end if;

  if row_rec.used_count >= row_rec.max_uses then
    return jsonb_build_object('ok', false, 'error', '이미 사용 완료된 이용 코드입니다.');
  end if;

  insert into public.license_code_redemptions (code, user_id, redeemed_at)
  values (cleaned, uid, now());

  update public.license_codes
  set used_count = used_count + 1,
      redeemed_by = uid,
      redeemed_at = now()
  where code = cleaned;

  grant_plan := coalesce(nullif(lower(trim(row_rec.plan_grant)), ''), 'lifetime');

  if grant_plan = 'annual' then
    select * into existing_ent
    from public.user_entitlements
    where user_id = uid
    for update;

    if found and existing_ent.plan_type = 'lifetime' then
      return jsonb_build_object('ok', true, 'plan', 'lifetime', 'preserved_lifetime', true);
    end if;

    days_to_add := greatest(1, coalesce(row_rec.grant_days, 365));
    if found and existing_ent.plan_type = 'annual' and existing_ent.paid_ends_at is not null and existing_ent.paid_ends_at > now() then
      base_ts := existing_ent.paid_ends_at;
    else
      base_ts := now();
    end if;
    new_end_ts := base_ts + make_interval(days => days_to_add);

    insert into public.user_entitlements (user_id, plan_type, paid_at, paid_ends_at, provider, order_id, updated_at)
    values (uid, 'annual', now(), new_end_ts, 'license_code', cleaned, now())
    on conflict (user_id) do update
      set plan_type = 'annual',
          paid_at = now(),
          paid_ends_at = new_end_ts,
          provider = 'license_code',
          order_id = cleaned,
          updated_at = now();

    return jsonb_build_object(
      'ok', true,
      'plan', 'annual',
      'paid_ends_at', to_char(new_end_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    );
  end if;

  insert into public.user_entitlements (user_id, plan_type, paid_at, provider, order_id, updated_at)
  values (uid, 'lifetime', now(), 'license_code', cleaned, now())
  on conflict (user_id) do update
    set plan_type = 'lifetime',
        paid_at = now(),
        provider = 'license_code',
        order_id = cleaned,
        updated_at = now();

  return jsonb_build_object('ok', true, 'plan', 'lifetime');
end;
$$;

-- 5) admin_list_overview() fallback 체험 기간 7일로 갱신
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
      coalesce(e.trial_ends_at, u.created_at + interval '7 days') as trial_ends_at,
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

-- ==================== (선택 실행) 기존 trial 계정의 체험 만료일을 7일로 늘리고 싶을 때만 아래 주석을 해제해 직접 실행하세요 ====================
-- update public.user_entitlements
-- set trial_ends_at = trial_started_at + interval '7 days',
--     updated_at = now()
-- where plan_type = 'trial'
--   and trial_ends_at < trial_started_at + interval '7 days';

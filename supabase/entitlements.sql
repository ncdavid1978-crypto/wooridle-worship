-- 워십북 (Worship-Book) 3일 무료 체험 · 평생 소장(₩10,000 / $9) · 라이선스 코드 DB 스키마
-- Supabase Dashboard → SQL Editor에 그대로 붙여넣어 실행하세요.

create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan_type text not null default 'trial' check (plan_type in ('trial', 'lifetime')),
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '3 days'),
  paid_at timestamptz,
  provider text, -- 'paddle' | 'dodo' | 'portone' | 'license_code' | 'owner'
  order_id text,
  updated_at timestamptz not null default now()
);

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

-- 예시 코드 발급 (원하실 때 직접 실행)
-- insert into public.license_codes (code, note, max_uses) values ('WB-DEMO-2026', '초기 후기 이벤트', 1);

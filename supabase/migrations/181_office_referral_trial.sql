-- =============================================================================
-- 181_office_referral_trial.sql — 세무사무소 소개 3개월 무료 + 무료 기간 사용량 = 스타터 (D-332, 사용자 2026-12-03 결정사항 검토 E)
-- 사용자 결정:
-- ① 세무사무소가 [고객사 초대 링크]로 소개해 가입한 회사만 무료 기간 = 월말 마감 3번까지(가입한 달 + 3달 뒤 세무 마감일,
--    25일 이후 가입은 한 달 더 — 일반 무료(D-201, 첫 마감까지)보다 두 달 길다)
-- ② 가입할 때 "OO세무사무소와 연결"을 물어(기본 체크) 회사가 동의하면 바로 연결. 안 해도 3개월 무료는 그대로
-- ③ 무료 기간 사용량 = 스타터 양(영수증 월 150장 · 매월 1일 새로, 서류→엑셀 월 20건, 저장 공간 10GB는 이미 스타터).
--    기능(예산·회사 양식·휴지통 기간)은 지금처럼(프로). 새로 가입하는 회사부터 — 이미 800장 받은 회사는 무료 기간 끝까지 그대로
-- =============================================================================

-- 1) 사무소 소개 코드(8자, 사무소마다 하나)
create or replace function private.gen_office_referral_code()
returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare v text;
begin
  loop
    v := array_to_string(array(select substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1) from generate_series(1, 8)), '');
    exit when not exists (select 1 from public.tax_offices where referral_code = v);
  end loop;
  return v;
end;
$$;
revoke all on function private.gen_office_referral_code() from public, anon, authenticated;

alter table public.tax_offices add column referral_code text unique check (referral_code is null or referral_code ~ '^[A-Z2-9]{8}$');
update public.tax_offices set referral_code = private.gen_office_referral_code() where referral_code is null;

create or replace function private.tax_office_referral_default()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.referral_code is null then new.referral_code := private.gen_office_referral_code(); end if;
  return new;
end;
$$;
revoke all on function private.tax_office_referral_default() from public, anon, authenticated;
create trigger tax_offices_referral_default before insert on public.tax_offices
  for each row execute function private.tax_office_referral_default();

-- 2) 회사: 소개한 사무소 · 스타터 양 무료 · 무료 월 지급 기록
alter table public.companies
  add column referred_office_id uuid references public.tax_offices (id) on delete set null,
  add column referred_at timestamptz,
  add column trial_starter_usage boolean not null default false,
  add column trial_grant_month text check (trial_grant_month is null or trial_grant_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
create index companies_referred_office_idx on public.companies (referred_office_id) where referred_office_id is not null;

create or replace function private.starter_receipts()
returns integer
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select monthly_receipts from public.billing_plans where code = 'starter'), 150)
$$;
revoke all on function private.starter_receipts() from public, anon, authenticated;

-- 새 회사(168 정의 + 스타터 양): 무료 종료일 · 스타터 양 표시 · 첫 지급 장수
create or replace function private.company_trial_defaults()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.trial_ends_on is null and not new.billing_exempt then new.trial_ends_on := private.trial_end_for((now() at time zone 'Asia/Seoul')::date); end if;
  if not new.billing_exempt then
    new.trial_starter_usage := true;
    new.receipt_credits_granted := private.starter_receipts();
  end if;
  return new;
end;
$$;
revoke all on function private.company_trial_defaults() from public, anon, authenticated;

-- 가입 무료 지급 줄(104 정의 + 스타터 양 회사는 스타터 월 장수)
create or replace function private.trial_grant_amount()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.reason = 'free_trial_grant' then
    new.delta := case when coalesce((select trial_starter_usage from public.companies where id = new.company_id), false)
                      then private.starter_receipts()
                      else coalesce(nullif(private.setting('trial_receipt_cap', ''), '')::integer, 800) end;
  end if;
  return new;
end;
$$;
revoke all on function private.trial_grant_amount() from public, anon, authenticated;

-- 스타터 양으로 쓰는 중: 새 무료 회사이고, 결제 중이 아니고, 면제가 아님(무료 기간이 끝나 결제 전이어도 스타터 양)
create or replace function private.starter_trial(p_company uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select c.trial_starter_usage and not c.billing_exempt from public.companies c where c.id = p_company), false)
     and not exists (select 1 from public.billing_subscriptions s where s.company_id = p_company and s.status in ('active', 'past_due'))
$$;
revoke all on function private.starter_trial(uuid) from public, anon, authenticated;

-- 사무소 소개 무료 종료일: 월말 마감 3번(시작 달 + 3달 뒤 5일, 25일 이후 가입은 한 달 더, 쉬는 날이면 앞 영업일)
create or replace function private.trial_end_for_office(p_start date)
returns date
language sql stable
set search_path = ''
as $$
  select private.prev_working_day(
    (date_trunc('month', p_start) + case when extract(day from p_start) >= 25 then interval '4 month' else interval '3 month' end)::date + 4)
$$;
revoke all on function private.trial_end_for_office(date) from public, anon, authenticated;

-- 3) 서류 → 엑셀: 스타터 양 무료 회사는 스타터 월 횟수(154 정의 + 한도 한 줄)
create or replace function private.doc_convert_limit(p_company uuid)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select case when private.starter_trial(p_company)
              then least(coalesce((private.effective_plan(p_company)).monthly_doc_converts, 0),
                         coalesce((select monthly_doc_converts from public.billing_plans where code = 'starter'), 20))
              else coalesce((private.effective_plan(p_company)).monthly_doc_converts, 0) end
$$;
revoke all on function private.doc_convert_limit(uuid) from public, anon, authenticated;

create or replace function public.doc_convert_begin(p_id uuid, p_member uuid, p_name text, p_mime text, p_path text, p_pages integer, p_message uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_member public.members;
  v_company public.companies;
  v_name text := left(coalesce(nullif(trim(p_name), ''), '서류'), 255);
  v_month text := private.kst_month(now());
  v_used integer;
  v_free boolean;
begin
  select * into v_member from public.members where id = p_member and status = 'approved';
  if v_member.id is null then raise exception 'NOT_FOUND'; end if;
  if p_pages is null or p_pages not between 1 and 5 then raise exception 'TOO_MANY_PAGES'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_member.company_id::text or split_part(p_path, '/', 2) <> v_member.id::text then
    raise exception 'INVALID_FILE';
  end if;
  select * into v_company from public.companies where id = v_member.company_id for update;
  insert into public.doc_convert_counts (company_id, month) values (v_company.id, v_month) on conflict do nothing;
  select used into v_used from public.doc_convert_counts where company_id = v_company.id and month = v_month for update;
  v_free := v_used < private.doc_convert_limit(v_company.id);
  if v_free then
    update public.doc_convert_counts set used = used + 1 where company_id = v_company.id and month = v_month;
  else
    if v_company.receipt_credits_granted - v_company.receipt_credits_used < p_pages then raise exception 'CONVERT_LIMIT'; end if;
    update public.companies set receipt_credits_used = receipt_credits_used + p_pages where id = v_company.id;
    insert into public.credit_ledger (company_id, delta, reason, member_id, note)
    values (v_member.company_id, -p_pages, 'doc_convert', v_member.id, format('%s (%s쪽)', v_name, p_pages));
  end if;
  insert into public.doc_conversions (id, company_id, member_id, name, mime, source_path, source_message_id, pages, credits, free)
  values (p_id, v_member.company_id, v_member.id, v_name, p_mime, p_path, p_message, p_pages, case when v_free then 0 else p_pages end, v_free);
  return jsonb_build_object('id', p_id, 'free', v_free);
end;
$$;

create or replace function public.doc_convert_quota()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_admin public.members := private.require_admin();
  v_plan public.billing_plans := private.effective_plan(v_admin.company_id);
  v_starter boolean := private.starter_trial(v_admin.company_id);
begin
  return jsonb_build_object(
    'month', private.kst_month(now()),
    'used', coalesce((select used from public.doc_convert_counts where company_id = v_admin.company_id and month = private.kst_month(now())), 0),
    'limit', private.doc_convert_limit(v_admin.company_id),
    'unlimited', v_plan.doc_converts_unlimited and not v_starter,
    'plan', case when v_starter then '무료 기간' else v_plan.name end
  );
end;
$$;

-- 4) 매월 1일(170 정의 + 무료 회사): 결제 중인 회사 = 요금제 월 장수, 스타터 양 무료 회사 = 스타터 월 장수(이월 없음).
--    무료 회사는 가입한 달은 가입 때 받았으므로 다음 달부터, 무료 기간이 남은 동안만
create or replace function public.billing_monthly_grant(p_today date)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_month text := to_char(p_today, 'YYYY-MM');
  r record;
  n integer := 0;
begin
  if extract(day from p_today) <> 1 then return 0; end if;
  for r in
    select s.company_id, p.monthly_receipts
      from public.billing_subscriptions s join public.billing_plans p on p.code = s.plan_code
     where s.status in ('active', 'past_due') and coalesce(s.last_grant_month, '') <> v_month
     for update of s
  loop
    update public.companies set receipt_credits_granted = receipt_credits_used + r.monthly_receipts where id = r.company_id;
    insert into public.credit_ledger (company_id, delta, reason) values (r.company_id, r.monthly_receipts, 'plan_grant');
    update public.billing_subscriptions set last_grant_month = v_month where company_id = r.company_id;
    n := n + 1;
  end loop;
  for r in
    select c.id
      from public.companies c
     where c.trial_starter_usage and not c.billing_exempt
       and c.trial_ends_on is not null and c.trial_ends_on >= p_today
       and coalesce(c.trial_grant_month, '') <> v_month
       and to_char(c.created_at at time zone 'Asia/Seoul', 'YYYY-MM') < v_month
       and not exists (select 1 from public.billing_subscriptions s where s.company_id = c.id and s.status in ('active', 'past_due'))
     for update of c
  loop
    update public.companies set receipt_credits_granted = receipt_credits_used + private.starter_receipts(), trial_grant_month = v_month where id = r.id;
    insert into public.credit_ledger (company_id, delta, reason) values (r.id, private.starter_receipts(), 'free_trial_grant');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.billing_monthly_grant(date) from public, anon, authenticated;

-- 5) 소개 링크 화면(로그인 전): 코드 → 사무소 이름
create or replace function public.office_referral_info(p_code text)
returns text
language sql stable security definer
set search_path = ''
as $$
  select name from public.tax_offices where referral_code = upper(btrim(coalesce(p_code, '')))
$$;
revoke all on function public.office_referral_info(text) from public;
grant execute on function public.office_referral_info(text) to anon, authenticated;

-- 사무소 화면: 우리 사무소 소개 코드(활성 구성원)
create or replace function public.my_office_referral_code()
returns text
language sql stable security definer
set search_path = ''
as $$
  select o.referral_code from public.tax_offices o where o.id = (private.my_tax_office_member()).office_id
$$;
revoke all on function public.my_office_referral_code() from public, anon;
grant execute on function public.my_office_referral_code() to authenticated;

-- 6) 회사 등록 직후(회사를 만든 최고 관리자, 만든 지 하루 안, 결제·소개 기록 없음): 소개 적용 + (동의하면) 사무소 연결
create or replace function public.apply_office_referral(p_code text, p_connect boolean)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin public.members := private.require_admin();
  c public.companies;
  o public.tax_offices;
  v_connected boolean := false;
begin
  if v_admin.role <> 'super_admin' then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  select * into o from public.tax_offices where referral_code = upper(btrim(coalesce(p_code, '')));
  if o.id is null then raise exception 'INVALID_REFERRAL_CODE'; end if;
  select * into c from public.companies where id = v_admin.company_id for update;
  if c.referred_office_id is not null or c.first_purchase_at is not null or c.billing_exempt or c.trial_ends_on is null
     or c.created_at < now() - interval '1 day' then
    raise exception 'REFERRAL_NOT_ALLOWED';
  end if;
  update public.companies
     set referred_office_id = o.id, referred_at = now(),
         trial_ends_on = greatest(c.trial_ends_on, private.trial_end_for_office((c.created_at at time zone 'Asia/Seoul')::date))
   where id = c.id;
  if coalesce(p_connect, false) and not exists (select 1 from public.company_tax_offices t where t.company_id = c.id and t.released_at is null) then
    insert into public.company_tax_offices (company_id, office_name, office_email, office_id, updated_by_member_id)
    values (c.id, o.name, o.contact_email, o.id, v_admin.id)
    on conflict (company_id) do update
       set office_name = excluded.office_name, office_email = excluded.office_email, office_id = excluded.office_id,
           agent_name = null, agent_email = null, agent_phone = null, assigned_member_id = null,
           released_at = null, released_office_name = null, updated_by_member_id = excluded.updated_by_member_id, updated_at = now();
    v_connected := true;
  end if;
  return jsonb_build_object('office_id', o.id, 'office_name', o.name, 'connected', v_connected,
                            'trial_ends_on', (select trial_ends_on from public.companies where id = c.id));
end;
$$;
revoke all on function public.apply_office_referral(text, boolean) from public, anon;
grant execute on function public.apply_office_referral(text, boolean) to authenticated;

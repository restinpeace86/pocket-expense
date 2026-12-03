-- =============================================================================
-- 182_office_connect_trial.sql — 세무사무소와 연결하면 3달 무료 (D-333, D-332 수정, 사용자 2026-12-04)
-- 사용자 결정:
-- ① 3달 무료 조건 = "소개 링크로 가입"이 아니라 "무료 기간 안에 세무사무소가 실제로 연결됨"(사무소가 등록해 연결됨이 된 순간).
--    회사가 직접 사무소 이메일을 넣든, 연결 링크로 사무소가 들어오든, 사무소 소개 링크로 가입하든 똑같이. 한 번만.
-- ② "월말 마감 3번까지"는 직관적이지 않다 → "3달 무료". 종료일 = 가입일 + 3달 뒤 첫 세무 마감일(5일, 쉬는 날이면 앞 영업일)
--    — 3달보다 짧아지지 않게
-- 대상: 2026-12-03 이후 가입한 무료 회사(trial_starter_usage), 결제·면제 아님, 무료 기간이 아직 남음.
-- 기존 칸 재사용: companies.referred_office_id(3달 무료를 준 사무소) · referred_at(그 시각 = 한 번만 표시)
-- =============================================================================

-- 1) 3달 무료 종료일(181 정의를 바꿈): 가입일 + 3달 뒤 첫 세무 마감일
create or replace function private.trial_end_for_office(p_start date)
returns date
language sql stable
set search_path = ''
as $$
  with t as (select (p_start + interval '3 month')::date as d)
  select case when private.prev_working_day(date_trunc('month', d)::date + 4) >= d
              then private.prev_working_day(date_trunc('month', d)::date + 4)
              else private.prev_working_day((date_trunc('month', d) + interval '1 month')::date + 4) end
    from t
$$;
revoke all on function private.trial_end_for_office(date) from public, anon, authenticated;

-- 2) 사무소가 연결됨(office_id 있음, 해제 아님)이 되는 순간 → 무료 기간을 3달로(한 번만)
create or replace function private.office_connect_trial()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.companies;
begin
  if new.office_id is null or new.released_at is not null then return new; end if;
  select * into c from public.companies where id = new.company_id for update;
  if c.id is null or not c.trial_starter_usage or c.billing_exempt or c.first_purchase_at is not null
     or c.referred_at is not null or c.trial_ends_on is null or c.trial_ends_on < (now() at time zone 'Asia/Seoul')::date then
    return new;
  end if;
  update public.companies
     set referred_office_id = new.office_id, referred_at = now(),
         trial_ends_on = greatest(c.trial_ends_on, private.trial_end_for_office((c.created_at at time zone 'Asia/Seoul')::date))
   where id = c.id;
  return new;
end;
$$;
revoke all on function private.office_connect_trial() from public, anon, authenticated;
create trigger company_tax_offices_connect_trial after insert or update of office_id, released_at on public.company_tax_offices
  for each row execute function private.office_connect_trial();

-- 3) 소개 링크로 가입(181 정의를 바꿈): 무료 연장은 연결 트리거가 한다. 여기서는 동의했을 때 사무소 연결만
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
  if c.billing_exempt or c.created_at < now() - interval '1 day' then raise exception 'REFERRAL_NOT_ALLOWED'; end if;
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

-- 4) 이미 연결된 대상 회사(적용 전 운영 0곳 확인)도 같은 기준으로
update public.companies c
   set referred_office_id = t.office_id, referred_at = now(),
       trial_ends_on = greatest(c.trial_ends_on, private.trial_end_for_office((c.created_at at time zone 'Asia/Seoul')::date))
  from public.company_tax_offices t
 where t.company_id = c.id and t.office_id is not null and t.released_at is null
   and c.trial_starter_usage and not c.billing_exempt and c.first_purchase_at is null and c.referred_at is null
   and c.trial_ends_on is not null and c.trial_ends_on >= (now() at time zone 'Asia/Seoul')::date;

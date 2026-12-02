-- =============================================================================
-- 177_card_reconcile_skip.sql — 법인카드 대조 안내 미루기·이번 달 안 보기 (D-324, 사용자 2026-12-02)
-- 사용자 지시: "계속 보이게 하지 마. 이번 달 안 보기나 1주일 뒤에 보기가 있어야지 — 껐는데 또 보이고 또 보이면…"
-- - 회사 관리자가 그 달(마감할 달) 카드 대조 안내를 [1주일 뒤에 다시 보기](until = 오늘+7) 또는 [이번 달은 안 할게요](until = null)
-- - 미룬 동안·안 보기인 달은: 1일·3일·5일 마감 알림에서 카드 대조 권유를 빼고(has_cards·card_missing = false),
--   세무 마감 화면의 '마감 전 권장' 칸과 월 마감 도우미의 카드 대조 권유를 숨긴다(작게 '다시 보기'만 남김)
-- - 다음 달(다음 마감할 달)은 다시 안내한다. 대조 자체는 언제든 할 수 있다(막지 않음)
-- - 회사 단위(관리자 누가 눌러도 회사 전체). 쓰기는 함수로만, 읽기는 그 회사 관리자
-- =============================================================================

create table public.card_reconcile_skips (
  company_id uuid not null references public.companies (id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  until date, -- null = 그 달은 안 봄, 날짜 = 그날 전까지 미룸
  created_by_name text check (created_by_name is null or char_length(created_by_name) <= 50),
  created_at timestamptz not null default now(),
  primary key (company_id, month)
);
alter table public.card_reconcile_skips enable row level security;
alter table public.card_reconcile_skips force row level security;
revoke all on public.card_reconcile_skips from anon, authenticated;
grant select on public.card_reconcile_skips to authenticated;
create policy card_reconcile_skips_select on public.card_reconcile_skips for select to authenticated
  using (company_id = (select private.current_company_id()) and (select private.is_admin()));

-- 미루기(p_days 1~31) 또는 그 달 안 보기(p_days null)
create or replace function public.skip_card_reconcile(p_month text, p_days integer default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin public.members := private.require_admin();
begin
  if p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'INVALID_MONTH'; end if;
  if p_days is not null and (p_days < 1 or p_days > 31) then raise exception 'INVALID_DAYS'; end if;
  insert into public.card_reconcile_skips (company_id, month, until, created_by_name)
  values (v_admin.company_id, p_month, case when p_days is null then null else (now() at time zone 'Asia/Seoul')::date + p_days end, v_admin.name)
  on conflict (company_id, month) do update set until = excluded.until, created_by_name = excluded.created_by_name, created_at = now();
end;
$$;

-- 다시 보기
create or replace function public.unskip_card_reconcile(p_month text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin public.members := private.require_admin();
begin
  delete from public.card_reconcile_skips where company_id = v_admin.company_id and month = p_month;
end;
$$;
revoke all on function public.skip_card_reconcile(text, integer), public.unskip_card_reconcile(text) from public, anon;
grant execute on function public.skip_card_reconcile(text, integer), public.unskip_card_reconcile(text) to authenticated;

-- 그 날짜에 안내를 숨기는지(서버 계산용)
create or replace function private.card_reconcile_skipped(p_company uuid, p_month text, p_today date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.card_reconcile_skips s where s.company_id = p_company and s.month = p_month and (s.until is null or s.until > p_today))
$$;
revoke all on function private.card_reconcile_skipped(uuid, text, date) from public, anon, authenticated;

-- 마감 알림 대상(100 정의 + 미룬·안 보는 달은 카드 대조 권유 빼기)
create or replace function public.closing_admin_targets(p_today date default ((now() at time zone 'Asia/Seoul')::date))
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with n as (
    select date_trunc('month', p_today)::date as first_day union all select (date_trunc('month', p_today) + interval '1 month')::date
  ), sched as (
    select to_char(n.first_day - interval '1 month', 'YYYY-MM') as month,
           n.first_day,
           private.prev_working_day(n.first_day) as d1,
           private.prev_working_day(n.first_day + 2) as d3,
           private.prev_working_day(n.first_day + 4) as d5,
           private.prev_working_day(n.first_day + 1) as cutoff
      from n
  ), today as (
    select s.month, s.first_day, s.cutoff, s.d5,
           case when s.d5 = p_today then 'close_due' when s.d3 = p_today then 'hometax_missing' when s.d1 = p_today then 'week_start' end as kind
      from sched s
     where p_today in (s.d1, s.d3, s.d5)
  ), co as (
    select t.*, c.id as company_id,
           not exists (select 1 from public.hometax_uploads h where h.company_id = c.id and h.month = t.month) as hometax_missing,
           exists (select 1 from public.monthly_closings mc where mc.company_id = c.id and mc.year_month = t.month and mc.status = 'closed') as closed,
           (select count(distinct e.id) from public.expense_claims e join public.expense_items i on i.claim_id = e.id
             where e.company_id = c.id and e.status = 'submitted' and i.expense_date < t.first_day) as pending,
           exists (select 1 from public.corporate_cards cc where cc.company_id = c.id and cc.is_active)
             and not private.card_reconcile_skipped(c.id, t.month, p_today) as has_cards
      from today t cross join public.companies c
  ), co2 as (
    select co.*, co.has_cards and not exists (select 1 from public.card_reconciliations r where r.company_id = co.company_id and r.month = co.month) as card_missing
      from co
  )
  select coalesce(jsonb_agg(jsonb_build_object('company_id', m.company_id, 'member_id', m.id, 'kind', co2.kind, 'month', co2.month, 'cutoff', co2.cutoff, 'due', co2.d5,
                                               'pending', co2.pending, 'hometax_missing', co2.hometax_missing, 'closed', co2.closed,
                                               'has_cards', co2.has_cards, 'card_missing', co2.card_missing)), '[]'::jsonb)
    from co2
    join public.members m on m.company_id = co2.company_id and m.status = 'approved' and m.role in ('super_admin', 'admin')
   where co2.kind = 'week_start'
      or (co2.kind = 'hometax_missing' and (co2.hometax_missing or co2.pending > 0 or (co2.card_missing and not co2.closed)))
      or (co2.kind = 'close_due' and (not co2.closed or co2.pending > 0));
$$;
revoke all on function public.closing_admin_targets(date) from public, anon, authenticated;
grant execute on function public.closing_admin_targets(date) to service_role;

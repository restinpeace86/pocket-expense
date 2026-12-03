-- 112_drop_payout_day.sql — 정산 지급일 되돌림(migration 180, D-331): 칸·함수가 없고, 회사 설정 변경 이력은 그대로 남음
begin;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'companies' and column_name = 'payout_day') then raise exception 'FAIL column remains'; end if;
  if exists (select 1 from pg_proc where proname = 'set_payout_day') then raise exception 'FAIL function remains'; end if;
end $$;
select 'OK 112' as result;
rollback;

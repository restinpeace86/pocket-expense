-- =============================================================================
-- 179_payout_day.sql — 회사 정산 지급일 (D-330, 사용자 2026-12-03 결정사항 검토 B-4)
-- 사용자 방향: 개인카드·현금 지출 흐름을 끝까지 — 직원이 '언제 받는지' 알 수 있게.
-- - companies.payout_day: 매월 N일(1~28), null = 정하지 않음(지급 예정일을 보여 주지 않음)
-- - 지급 예정일 = 정산 달(D-161: 마감 안 상신 = 사용한 달, 늦으면 상신한 달)의 다음 달 N일, 쉬는 날이면 앞 영업일 — 화면(TS)에서 계산
-- - 바꾸기는 회사 관리자만 set_payout_day, 변경 이력(D-303)에 '마감 일정 › 정산 지급일'로 남김
-- 172 정의 + settings_fmt 'month_day' 종류 + settings_track_company 열 하나
-- =============================================================================

alter table public.companies add column payout_day smallint check (payout_day between 1 and 28);
comment on column public.companies.payout_day is '정산 지급일(매월 N일, 1~28). null = 정하지 않음 (D-330)';

create or replace function private.settings_fmt(p_kind text, p_val jsonb)
returns text
language plpgsql immutable
set search_path = ''
as $$
begin
  if p_kind = 'month_day' then return case when p_val is null or p_val = 'null'::jsonb then '정하지 않음' else '매월 ' || (p_val #>> '{}') || '일' end; end if;
  if p_val is null or p_val = 'null'::jsonb then return '없음'; end if;
  case p_kind
    when 'bool' then return case when p_val = 'true'::jsonb then '켬' else '끔' end;
    when 'won' then return to_char((p_val #>> '{}')::numeric, 'FM999,999,999,990') || '원';
    when 'days' then return (p_val #>> '{}') || '일';
    when 'meal_mode' then return case p_val #>> '{}' when 'split' then '초과분 개인 부담' when 'notify' then '전부 지원·표시만' else p_val #>> '{}' end;
    when 'fuel_mode' then return case p_val #>> '{}' when 'fixed' then 'km당 정한 단가' when 'opinet' then '그날 전국 평균 유가' else p_val #>> '{}' end;
    when 'form_status' then return case p_val #>> '{}' when 'draft' then '작성 중' when 'active' then '사용 중' when 'old' then '이전 버전' when 'deleted' then '삭제' else p_val #>> '{}' end;
    else return p_val #>> '{}';
  end case;
end;
$$;

create or replace function private.settings_track_company()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  c jsonb;
  m text;
  v_changes jsonb;
  -- [열, 이름, 종류, 메뉴, 영역]
  v_cols jsonb := '[
    ["name","회사 이름","text","회사정보","company"],
    ["business_number","사업자등록번호","text","회사정보","company"],
    ["meal_limit_enabled","1인 한도 적용","bool","식대 한도","policy"],
    ["meal_limit_per_person","1식 1인당 한도","won","식대 한도","policy"],
    ["meal_limit_mode","한도를 넘으면","meal_mode","식대 한도","policy"],
    ["fuel_enabled","자차 유류비","bool","자차 유류비","policy"],
    ["fuel_rate_mode","계산 방법","fuel_mode","자차 유류비","policy"],
    ["fuel_rate_per_km","km당 단가","won","자차 유류비","policy"],
    ["odometer_photo_required","계기판 사진 필수","bool","자차 유류비","policy"],
    ["per_diem_enabled","출장 일비","bool","출장 일비","policy"],
    ["per_diem_amount","하루 일비","won","출장 일비","policy"],
    ["payout_day","정산 지급일","month_day","마감 일정","policy"]
  ]'::jsonb;
begin
  for m in select distinct x ->> 3 from jsonb_array_elements(v_cols) x loop
    v_changes := '[]'::jsonb;
    for c in select x from jsonb_array_elements(v_cols) x where x ->> 3 = m loop
      if (o -> (c ->> 0)) is distinct from (n -> (c ->> 0)) then
        v_changes := v_changes || jsonb_build_array(jsonb_build_object('label', c ->> 1, 'from', private.settings_fmt(c ->> 2, o -> (c ->> 0)), 'to', private.settings_fmt(c ->> 2, n -> (c ->> 0))));
      end if;
    end loop;
    if jsonb_array_length(v_changes) > 0 then
      perform private.settings_log(new.id, (select x ->> 4 from jsonb_array_elements(v_cols) x where x ->> 3 = m limit 1), m, 'change', null, v_changes);
    end if;
  end loop;
  return null;
end;
$$;

create or replace function public.set_payout_day(p_day integer)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin public.members := private.require_admin();
begin
  if p_day is not null and (p_day < 1 or p_day > 28) then
    raise exception 'INVALID_DAY';
  end if;
  update public.companies set payout_day = p_day where id = v_admin.company_id;
end;
$$;
revoke all on function public.set_payout_day(integer) from public, anon;
grant execute on function public.set_payout_day(integer) to authenticated;

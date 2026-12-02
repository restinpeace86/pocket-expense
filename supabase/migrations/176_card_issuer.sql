-- =============================================================================
-- 176_card_issuer.sql — 법인카드 카드사·카드 종류 (D-323, 사용자 2026-12-02)
-- 사용자 지시: "법인카드 입력 시 어느 카드사 건지 넣고, 카드사 로그인 페이지로 가는 링크를 동적으로, 최대한 그쪽에 맞춰서"
-- - issuer: 카드사(신한·KB국민·삼성·현대·하나·우리·롯데·BC·NH농협·기타). 카드 내역 대조 화면이 카드사별 사이트 링크·메뉴 경로를 보여 준다
-- - card_kind: corporate(법인 명의 법인카드) / business(대표자 명의 개인사업자 사업용 카드) — 카드사 사이트에서 내역을 받는 메뉴가 다르다
-- - 예전 카드는 비워 둔다(null = 아직 안 고름). 새 카드는 화면에서 고르게 한다. 표·정책은 그대로(같은 표에 칸 2개)
-- =============================================================================

alter table public.corporate_cards
  add column issuer text check (issuer in ('shinhan', 'kb', 'samsung', 'hyundai', 'hana', 'woori', 'lotte', 'bc', 'nh', 'other')),
  add column card_kind text check (card_kind in ('corporate', 'business'));

comment on column public.corporate_cards.issuer is '카드사(D-323) — 카드 내역 대조 안내용, null = 아직 안 고름';
comment on column public.corporate_cards.card_kind is 'corporate 법인 명의 / business 대표자 명의 사업용 카드(D-323)';

# 정산 지급일 + 마감 지나 상신 안내 (D-330)

- 구현 일시: 2026-12-03
- 구현 대상: 결정사항 검토 B-4

## 변경 사항
- `supabase/migrations/179_payout_day.sql`: companies.payout_day(1~28, null), set_payout_day(관리자), 변경 이력(settings_fmt 'month_day', settings_track_company 열 추가). DB 테스트 `supabase/tests/112_payout_day.sql`
- `src/lib/expense/deadline.ts`: payoutDate · claimSettleMonth · upcomingPayout · mdDayLabel (+ 테스트)
- `src/components/admin/payout-day-section.tsx`(새) + `settings/section.tsx`(마감 일정 탭) + `settings/actions.ts` setPayoutDayAction + `lib/admin/queries.ts` getPayoutDay
- `src/app/workspace/[id]/admin/payouts/page.tsx`: 정산 지급일·다음 지급일 한 줄
- `src/lib/employee/settlements.ts`, `src/components/employee/settlements-view.tsx`: 정산 대기 카드 지급 예정일
- `src/lib/employee/claim.ts`, `editor-types.ts`, `claim-editor.tsx`: 상신 창 늦은 영수증 안내·지급 예정일
- `src/lib/supabase/database.types.ts`: payout_day · set_payout_day 손으로 추가
- E2E `.responsive/live/e2e-payout-day.mjs`(19, 화면 11장 직접 확인)

## 특이 사항
- 결정사항 문서의 팝업 예시 날짜는 기존 D-161 규칙과 달라 D-161 기준으로 맞춤(늦게 상신 = 상신한 달 정산 → 다음 달 지급일).
- 화면 확인 중 상신 창 "사비 지급 예정 … · … 지급 예정" 반복 문구를 "사비 N원 · M/D 지급 예정"으로 고침.

## 되돌림 (D-331, 같은 날)
- 사용자: "정산 지급일 굳이 넣을 필요 있어? 고정 안 하고 — 늦게 올린 건 그다음 청구 마감 때 일괄로".
- 지급일 설정·직원 지급 예정일·정산 지급 관리 지급일 줄 제거(파일은 f2879ad 상태로), `payout-day-section.tsx` 삭제, deadline.ts에서 payoutDate·upcomingPayout 삭제(claimSettleMonth·mdDayLabel은 상신 창에 씀).
- 상신 창: "M월분 청구와 함께 다음 청구 마감인 M/D(요일) 뒤 일괄 지급돼요". 제때 올린 결의서는 예전대로 "사비 지급 예정 N원".
- `supabase/migrations/180_drop_payout_day.sql`: payout_day·set_payout_day 삭제, settings_fmt·settings_track_company 172 정의로. 테스트 `supabase/tests/112_drop_payout_day.sql`(179 테스트는 지움). 운영에서 지급일을 정한 회사 0곳 확인 후 적용.
- 새 코드를 먼저 배포한 뒤 DB 칸을 지움(배포 전 코드가 칸을 읽으므로).
- E2E `.responsive/live/e2e-late-claim.mjs`(6, 화면 5장 확인) — `e2e-payout-day.mjs`는 지움.

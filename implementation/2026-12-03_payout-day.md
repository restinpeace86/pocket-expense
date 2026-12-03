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

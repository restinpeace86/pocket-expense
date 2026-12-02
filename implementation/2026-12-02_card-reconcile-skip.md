# 카드 대조 안내 미루기·이번 달 안 보기 (D-324)

- 구현 일시: 2026-12-02
- 계기: 사용자 "계속 보이게 하지 마. 이번 달 안 보기나 1주일 뒤에 보기가 있어야지 — 껐는데 또 보이고 또 보이면…"

## 변경
- DB migration 177(운영 반영, 사용자 승인): card_reconcile_skips + skip/unskip 함수 + closing_admin_targets(미룬 달은 has_cards·card_missing false). DB 테스트 110
- src/lib/cards/skip.ts(+테스트)·skip-server.ts, reconcile/actions.ts skip·unskip 액션, card-skip-buttons.tsx
- 세무 마감 화면 권장 칸(card-reconcile-status.tsx): 버튼 + 미룬 뒤 한 줄·[다시 보기]
- 월 마감 도우미: 미룸 = 남은 단계지만 지금 단계 아님, 안 보기 = 끝난 단계
- database.types.ts: 표·함수 두 개만 직접 추가

## 검증
- tsc · vitest 555 · build · DB dry-run(110) · E2E .responsive/live/e2e-card-skip.mjs 로컬·운영

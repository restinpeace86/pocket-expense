# 법인카드 카드사·카드 종류 + 카드사별 내역 받기 안내 (D-323)

- 구현 일시: 2026-12-02
- 계기: 카드 대조는 매달 카드사 사이트에서 엑셀을 받아 올려야 함. 자동 연동(유료 API)은 고객이 늘면 추가 상품으로(사용자 방향), 지금은 수동을 덜 귀찮게. 사용자 지시: "카드 입력 때 카드사를 넣고, 카드사 로그인 페이지 링크를 동적으로, 최대한 그쪽에 맞춰서"

## 변경
- DB: migration 176 — `corporate_cards.issuer`, `card_kind`(null 허용, check). 운영 반영 2026-12-02(사용자 승인). DB 테스트 109(값 제한·예전 카드 null·관리자 넣기/바꾸기·다른 회사 격리)
- `src/lib/cards/issuers.ts`: 카드사별 홈페이지·로그인·메뉴 순서, `guideGroups`(+ 단위 테스트)
- 카드 등록·수정(`corporate-cards-view.tsx`, actions): 카드사·카드 종류 선택(새 카드 필수), 목록에 "신한카드(대표자 명의)"·"카드사 미입력" 배지
- 대조 화면(`reconcile/page.tsx` + `card-download-guide.tsx`): 카드사별 안내·[홈페이지 열기](새 창)
- `database.types.ts`: 두 칸만 직접 추가(db:types 생성기 버전이 바뀌어 관계없는 형식 변경이 섞여서 — 다음에 생성기 정리 필요)

## 검증
- tsc · vitest 551 · build · DB dry-run(109) · 운영 migrate
- E2E `.responsive/live/e2e-card-issuer.mjs` 로컬·운영 ALL_OK(390·1280 넘침 없음, 스크린샷 확인)

## 특이 사항
- 법인카드 메뉴 경로는 로그인 뒤라 공개 자료로 다 확인 못 함 → 공통 순서. 실제 화면 확인되는 카드사부터 고친다

# 2026-12-01 설정 마법사 준비물 · 입사일 엑셀로 한 번에 (D-321, 9-51)

## 구현 대상
- 사용자 지시(2026-12-01): "추천하는 거 정도만 해(시작 전 준비물 체크리스트), 한 번에 올리는 것(입사일)도 만들어 놓던가"

## 변경 사항
- src/lib/admin/setup-wizard.ts: SETUP_PREP·setupPrep(근태 켤 때만 근태 줄) (+test)
- src/components/admin/setup-prep-list.tsx: 접는 카드 + [인쇄하기](새 창, 체크 칸) · admin/setup/page.tsx에 붙임(다 끝나면 숨김)
- src/lib/attendance/hire-import.ts(+test): 날짜 읽기·줄 맞추기·양식 줄
- src/components/admin/leave-admin.tsx HireBatchSheet: [양식 받기]·[엑셀 올리기](xlsx 동적 불러오기, 브라우저에서 읽음) → 칸 채움 → 기존 저장
- 새 DB 없음

## 검증
- tsc · vitest 547 · build 통과
- E2E .responsive/live/e2e-hire-excel.mjs(로컬): 준비물 펼침·근태 꺼짐 근태 줄 없음·카드 전체 번호 안내·인쇄 창 · 근태 켬 입사일 줄 · 양식 = 입사일 없는 3명 + 안내 시트 · 2명 채움(2025.7.1·엑셀 날짜), 틀린 값 줄 번호·이유 · 저장 = DB·변경 이력, 틀린 직원은 그대로 · 390·1280 넘침 없음 — ALL_OK, leftovers []

## 특이 사항
- 이미 쓴 연차(앱 쓰기 전 사용분)는 저장 자리가 없어 범위 밖 — 하려면 새 칸 + 남은 연차 계산 변경(Spec·DB 승인 필요)
- 설정 전체를 엑셀·설문으로 한 번에 올리는 것은 하지 않음(마법사와 중복, 결재라인 등 순서 의존, 오류 안내 어려움)

// 월 마감 도우미(D-315, 사용자 2026-11-26 "마감일 할 일을 설정 마법사처럼 순서대로"):
// 지난달 세무 마감을 3단계로 — ① 결재 대기 정리 → ② 법인카드 내역 대조(법인카드가 있는 회사만) → ③ 세무사무소에 넘기기
// 홈택스 자료는 단계가 아니라 선택 안내(D-322): 세무사는 홈택스 자료를 수임으로 직접 받는 게 보통이고, 사업용 신용카드 매입은 다음 달 15일쯤 홈택스에 들어와 5일 마감 안에는 없다.
// 단계 상태는 따로 저장하지 않고 실제 데이터로 판단한다(승인 대기 0건 · 대조 저장·모두 처리 · 마감 완료).
// 막지 않는다 — 앞 단계가 남아 있어도 다음 단계로 갈 수 있다(회사가 결정, 알려 주기만)

export type ClosingInput = {
  month: string; // 마감할 달 YYYY-MM
  pendingClaims: number; // 이 달까지 쓴 영수증이 든 승인 대기 결의서(D-166)
  hasCards: boolean; // 사용 중 법인카드
  card: { kind: "none" } | { kind: "open"; open: number; total: number } | { kind: "done"; total: number };
  cardSkip?: { active: boolean; until: string | null }; // D-324 카드 대조 안내 미루기·이번 달 안 보기
  hometaxFiles: number; // 이 달 올린 홈택스 자료(선택 안내에 표시만, 단계 아님 D-322)
  closed: boolean; // 세무 마감 완료
  officeName: string | null; // 연결된 세무사무소
};

export type ClosingStepKey = "approvals" | "cards" | "handoff";
export type ClosingStep = { key: ClosingStepKey; title: string; done: boolean; status: string; snoozed?: boolean };

export function closingSteps(i: ClosingInput): ClosingStep[] {
  const steps: ClosingStep[] = [
    {
      key: "approvals",
      title: "결재 대기 정리",
      done: i.pendingClaims === 0,
      status: i.pendingClaims === 0 ? "승인 대기 없음" : `승인 대기 ${i.pendingClaims}건`,
    },
  ];
  if (i.hasCards) {
    // D-324: 대조 전이고 '이번 달 안 보기'면 끝난 것으로, '미루기'면 지금 단계에서 빼기(남은 단계로는 셈)
    const skipped = i.card.kind === "none" && i.cardSkip?.active;
    const monthOff = skipped && i.cardSkip?.until === null;
    const until = i.cardSkip?.until;
    steps.push({
      key: "cards",
      title: "법인카드 내역 대조",
      done: i.card.kind === "done" || !!monthOff,
      snoozed: skipped && !monthOff ? true : undefined,
      status: monthOff
        ? "이번 달은 안 함"
        : skipped && until
          ? `${Number(until.slice(5, 7))}/${Number(until.slice(8, 10))}까지 미룸`
          : i.card.kind === "none"
            ? "아직 안 함"
            : i.card.kind === "open"
              ? `처리 안 된 ${i.card.open}건`
              : i.card.total
                ? `맞지 않는 ${i.card.total}건 모두 처리`
                : "모두 맞음",
    });
  }
  steps.push({
    key: "handoff",
    title: i.officeName ? "마감하고 세무사무소에 알리기" : "마감하고 자료 받기",
    done: i.closed,
    status: i.closed ? "마감 완료" : "마감 전",
  });
  return steps;
}

export function closingProgress(steps: ClosingStep[]) {
  const done = steps.filter((s) => s.done).length;
  return { total: steps.length, done, percent: steps.length ? Math.round((done / steps.length) * 100) : 100, current: steps.find((s) => !s.done && !s.snoozed) ?? null };
}

// 관리자 홈 카드를 보일 때: 오늘이 마감할 달의 다음 달이고(1일~말일), 아직 마감 전이고, 마감할 거리가 있을 때(승인 지출 또는 승인 대기)
export function showClosingHomeCard(p: { month: string; today: string; closed: boolean; hasWork: boolean }): boolean {
  if (p.closed || !p.hasWork) return false;
  const [y, m] = p.month.split("-").map(Number);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  return p.today.slice(0, 7) === next;
}

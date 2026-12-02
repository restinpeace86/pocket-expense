// 법인카드 대조 안내 미루기·이번 달 안 보기(D-324). until null = 그 달 안 봄, 날짜 = 그날 전까지 미룸
export type CardSkip = { until: string | null } | null;
export type CardSkipState = { active: boolean; until: string | null };

export function cardSkipState(skip: CardSkip, today: string): CardSkipState {
  if (!skip) return { active: false, until: null };
  return { active: skip.until === null || skip.until > today, until: skip.until };
}

export function cardSkipLabel(s: CardSkipState): string {
  if (!s.active) return "";
  if (s.until === null) return "이번 달은 카드 대조 안내를 안 보기로 했어요";
  return `${Number(s.until.slice(5, 7))}/${Number(s.until.slice(8, 10))}까지 미뤘어요`;
}

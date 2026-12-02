import "server-only";
import { todayKst } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { cardSkipState, type CardSkipState } from "./skip";

// 그 달 카드 대조 안내를 미뤘는지(D-324). RLS: 그 회사 관리자만 읽는다(다른 사람은 늘 '안 미룸')
export async function getCardSkip(companyId: string, month: string): Promise<CardSkipState> {
  const supabase = await createClient();
  const { data } = await supabase.from("card_reconcile_skips").select("until").eq("company_id", companyId).eq("month", month).maybeSingle();
  return cardSkipState(data ? { until: data.until } : null, todayKst());
}

// 홈택스 자료 ↔ 회사가 올린 지출 대조 (D-327) — 세무사무소가 홈택스에서 받아 올린 파일로, 회사가 넘긴 자료에서 빠진 것·안 맞는 것을 찾는다.
// 짝 맞추기는 법인카드 대조(D-111)와 같은 규칙: 같은 금액 + 날짜 차이 + 카드 끝 4자리·가맹점 사업자번호(둘 다 있으면 같아야 함)
import { reconcile, type LedgerItem } from "@/lib/cards/reconcile";
import { detectColumns, toRows, type Cell, type ColumnExcludes, type ColumnKeys, type ColumnMap, type StatementRow } from "@/lib/cards/statement";
import type { ExportRow } from "@/lib/tax/export-rows";
import type { HometaxKind } from "./kinds";

export type ComparableKind = Exclude<HometaxKind, "other">;
export const COMPARABLE: ComparableKind[] = ["business_card", "cash_receipt", "tax_invoice"];
export const isComparable = (k: string): k is ComparableKind => (COMPARABLE as string[]).includes(k);

// 홈택스 내려받기 파일의 머리글 이름(공개 화면 기준). 실제 파일이 다르면 세무사무소가 열을 직접 고른다
export const HOMETAX_KEYS: ColumnKeys = {
  date: ["작성일자", "승인일자", "거래일자", "매출일자", "거래일시", "사용일자", "이용일자", "발행일자", "일자"],
  merchant: ["가맹점명", "공급자상호", "상호", "가맹점", "거래처"],
  amount: ["합계금액", "합계", "총금액", "거래금액", "승인금액", "매출금액", "이용금액", "금액"],
  card: ["카드번호"],
  status: ["취소여부", "거래구분", "승인구분"],
  bizNo: ["가맹점사업자번호", "가맹점사업자등록번호", "공급자사업자등록번호", "공급자등록번호", "사업자등록번호", "사업자번호"],
};
const HOMETAX_EXCLUDES: ColumnExcludes = {
  date: ["전송", "발급"], // 세금계산서는 작성일자가 거래일 — 발급·전송일자는 쓰지 않음
  amount: ["공급가액", "세액", "봉사료", "부가", "할부", "수수료", "포인트"],
  merchant: ["사업자", "공급받는자", "카드사"],
  bizNo: ["공급받는자"],
  card: ["카드사", "카드종류"],
};

// 날짜 차이 허용: 카드·현금영수증은 승인일 ±1일, 세금계산서는 작성일자가 실제 지출일과 며칠 다를 수 있어 ±7일
export const DAY_TOLERANCE: Record<ComparableKind, number> = { business_card: 1, cash_receipt: 1, tax_invoice: 7 };

export function detectHometaxColumns(table: Cell[][]) {
  return detectColumns(table, HOMETAX_KEYS, HOMETAX_EXCLUDES);
}

export type CompareLedger = LedgerItem & { evidenceType: string | null };

export function ledgerFromExport(rows: ExportRow[]): CompareLedger[] {
  return rows
    .filter((r) => (r.amount ?? 0) > 0)
    .map((r) => ({
      id: r.item_id,
      claimId: r.item_id,
      claimTitle: "",
      claimStatus: "approved",
      memberName: r.member_name ?? "",
      date: r.expense_date,
      amount: r.amount ?? 0,
      merchant: r.merchant_name ?? "",
      paymentMethod: r.payment_method,
      last4: r.card_last4 ?? null,
      bizNo: r.merchant_business_number?.replace(/\D/g, "") || null,
      evidenceType: r.evidence_type ?? null,
    }));
}

export type CompareResult = {
  matched: number;
  missing: StatementRow[]; // 홈택스엔 있는데 회사 자료엔 없음 → 회사에 확인
  personal: { row: StatementRow; item: CompareLedger }[]; // 사업용 카드로 결제됐는데 직원 사비로 청구(이중 지급 위험) — 카드 자료만
  extra: CompareLedger[]; // 회사 자료엔 있는데 이 홈택스 자료엔 없음(그 증빙 종류인 것만)
  cancelled: number;
  otherMonth: number; // 고른 달이 아닌 줄(빼고 대조)
  skipped: number; // 날짜·금액을 못 읽은 줄(합계·빈 줄)
};

// 회사 자료 쪽에서 "이 홈택스 자료에 있어야 하는 것"
function expectedIn(kind: ComparableKind, it: CompareLedger): boolean {
  if (kind === "business_card") return it.paymentMethod === "corporate_card";
  if (kind === "cash_receipt") return it.evidenceType === "cash_receipt";
  return it.evidenceType === "tax_invoice";
}

export function compareHometax(kind: ComparableKind, table: Cell[][], headerRow: number, map: ColumnMap, month: string, ledger: CompareLedger[]): CompareResult {
  const { rows, skipped } = toRows(table, headerRow, map, Number(month.slice(0, 4)));
  const inMonth = rows.filter((r) => r.date.startsWith(month));
  const r = reconcile(inMonth, ledger, DAY_TOLERANCE[kind]);
  const used = new Set([...r.matched, ...r.personal].map((x) => x.item.id));
  const byId = new Map(ledger.map((l) => [l.id, l]));
  const personal = kind === "business_card" ? r.personal.map((x) => ({ row: x.row, item: byId.get(x.item.id) as CompareLedger })) : [];
  return {
    matched: r.matched.length + (kind === "business_card" ? 0 : r.personal.length),
    missing: r.missing,
    personal,
    extra: ledger.filter((it) => !used.has(it.id) && it.date.startsWith(month) && expectedIn(kind, it)),
    cancelled: r.cancelled,
    otherMonth: rows.length - inMonth.length,
    skipped,
  };
}

// 회사에 보낼 확인 요청 문장 (요청 한 건은 500자까지 — 넘으면 나눠 보낸다)
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
export const KIND_SHORT: Record<ComparableKind, string> = { business_card: "사업용 카드", cash_receipt: "현금영수증", tax_invoice: "전자세금계산서" };

export function missingRequestBodies(kind: ComparableKind, rows: StatementRow[], max = 500): string[] {
  const head = `홈택스 ${KIND_SHORT[kind]}(매입) 내역에는 있는데 넘겨주신 자료에 없어요. 어떤 지출인지 알려 주시거나 영수증을 올려 주세요.`;
  const lines = rows.map((r) => `· ${md(r.date)} ${r.merchant || "가맹점 없음"} ${won(r.amount)}${r.last4 ? ` (카드 ${r.last4})` : ""}`.slice(0, 120));
  const out: string[] = [];
  let cur = head;
  for (const l of lines) {
    if ((cur + "\n" + l).length > max) {
      out.push(cur);
      cur = `${head}\n${l}`;
    } else cur += `\n${l}`;
  }
  if (cur !== head) out.push(cur);
  return out;
}

export function itemRequestBody(kind: ComparableKind, type: "personal" | "extra"): string {
  if (type === "personal") return "홈택스 사업용 카드 내역에 같은 결제가 있어요. 법인(사업용) 카드로 낸 것을 직원 사비로 청구해 이중 지급일 수 있어요. 확인해 주세요.";
  if (kind === "business_card") return "홈택스 사업용 카드 내역에서 이 결제를 찾지 못했어요. 홈택스에 등록 안 된 카드인지, 취소됐는지 확인해 주세요.";
  if (kind === "cash_receipt") return "홈택스 현금영수증(매입) 내역에서 찾지 못했어요. 회사 사업자번호로 '지출 증빙용' 발급을 받았는지 확인해 주세요.";
  return "홈택스 전자세금계산서(매입) 내역에서 찾지 못했어요. 세금계산서를 실제로 받았는지(종이 발급 포함) 확인해 주세요.";
}

"use server";

import { refresh } from "next/cache";
import { messageForDbError } from "@/lib/errors";
import { prepareHometaxUpload, removeHometaxFile } from "@/lib/hometax/upload";
import { compareHometax, detectHometaxColumns, isComparable, ledgerFromExport, type ComparableKind, type CompareResult } from "@/lib/hometax/compare";
import { hometaxCells } from "@/lib/hometax/server";
import type { ColumnMap } from "@/lib/cards/statement";
import { createClient } from "@/lib/supabase/server";
import { getTaxOfficeClients, getTaxOfficeMonth } from "@/lib/tax-office/queries";

// 세무사무소: 세무대리로 직접 받은 홈택스 자료를 고객사 달별 [홈택스 자료]에 올리기·지우기 (D-172). 볼 수 있는 고객사인지는 DB 함수가 다시 확인
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export async function uploadOfficeHometaxAction(companyId: string, formData: FormData): Promise<Result<{ rowCount: number }>> {
  if (!(await getTaxOfficeClients()).some((c) => c.company_id === companyId)) return { ok: false, error: messageForDbError({ message: "NOT_FOUND" }) };
  const up = await prepareHometaxUpload(companyId, formData);
  if ("error" in up) return { ok: false, error: up.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_hometax_upload_office", {
    p_company_id: companyId,
    p_month: up.month,
    p_kind: up.kind,
    p_file_path: up.path,
    p_file_name: up.fileName,
    p_file_size: up.fileSize,
    p_header: up.table.header,
    p_preview: up.table.preview,
    p_row_count: up.table.rowCount,
    p_memo: up.memo,
  });
  if (error) {
    await up.cleanup();
    return { ok: false, error: messageForDbError(error) };
  }
  refresh();
  return { ok: true, rowCount: up.table.rowCount };
}

// 홈택스 자료 ↔ 회사 지출 대조 (D-327). map이 없으면 머리글 이름으로 열을 찾고, 세무사무소가 고르면 그 열로 다시. 결과는 저장하지 않는다
export type HometaxCompareResponse = Result<{ kind: ComparableKind; month: string; headers: string[]; map: ColumnMap; result: CompareResult; excluded: number }>;

export async function compareOfficeHometaxAction(companyId: string, uploadId: string, map: ColumnMap | null): Promise<HometaxCompareResponse> {
  if (!(await getTaxOfficeClients()).some((c) => c.company_id === companyId)) return { ok: false, error: messageForDbError({ message: "NOT_FOUND" }) };
  const file = await hometaxCells(companyId, uploadId);
  if (!file) return { ok: false, error: "파일을 읽지 못했어요. 홈택스에서 내려받은 그대로인지 확인해 주세요." };
  if (!isComparable(file.kind)) return { ok: false, error: "‘기타 홈택스 자료’는 대조하지 않아요. 자료 종류를 골라 다시 올려 주세요." };
  const found = detectHometaxColumns(file.table);
  if (!found) return { ok: false, error: "날짜·금액 열을 찾지 못했어요. 홈택스 조회 화면에서 [엑셀 내려받기]로 받은 파일인지 확인해 주세요." };
  const width = found.headers.length;
  const okCol = (n: unknown, allowNone: boolean) => typeof n === "number" && Number.isInteger(n) && (n < width && n >= 0 || (allowNone && n === -1));
  const use: ColumnMap =
    map && okCol(map.date, false) && okCol(map.amount, false) && okCol(map.merchant, true) && (map.card === null || okCol(map.card, false)) && (map.status === null || okCol(map.status, false)) && (map.bizNo == null || okCol(map.bizNo, false))
      ? { date: map.date, amount: map.amount, merchant: map.merchant, card: map.card, status: map.status, bizNo: map.bizNo ?? null }
      : found.map;
  const data = await getTaxOfficeMonth(companyId, file.month);
  if (!data) return { ok: false, error: messageForDbError({ message: "NOT_FOUND" }) };
  const result = compareHometax(file.kind, file.table, found.headerRow, use, file.month, ledgerFromExport(data.rows));
  const excluded = data.excluded.draft + data.excluded.submitted + data.excluded.rejected;
  return { ok: true, kind: file.kind, month: file.month, headers: found.headers, map: use, result, excluded };
}

export async function deleteOfficeHometaxAction(id: string): Promise<Result> {
  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("delete_hometax_upload_office", { p_id: id });
  if (error) return { ok: false, error: messageForDbError(error) };
  await removeHometaxFile(path);
  refresh();
  return { ok: true };
}

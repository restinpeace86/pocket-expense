"use server";

import { redirect } from "next/navigation";
import { recordBusinessCheck } from "@/lib/business/record";
import { todayKst } from "@/lib/dates";
import { messageForDbError } from "@/lib/errors";
import { notifyOps } from "@/lib/ops-notify/server";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { cleanReferralCode, OFFICE_REF_COOKIE } from "@/lib/tax-office/referral";
import { notifyOfficeReferral } from "@/lib/tax-office/referral-notify";

export type FormState = { error: string | null; values?: Record<string, string> };

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const optional = (formData: FormData, key: string) => text(formData, key) || null;

// 회사 생성 (첫 관리자 = 최고 관리자, spec/features/auth-onboarding.md §2)
export async function createCompanyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const departments = formData.getAll("departments").map((d) => String(d).trim()).filter(Boolean);
  const businessNumber = text(formData, "businessNumber").replace(/\D/g, "");
  await recordBusinessCheck(supabase, businessNumber);

  const { data: companyId, error } = await supabase.rpc("create_company", {
    p_company_name: text(formData, "companyName"),
    p_business_number: businessNumber,
    p_departments: departments,
    p_my_name: text(formData, "name"),
    p_my_phone: text(formData, "phone"),
    // "부서 없음"(대표·임원)은 빈 값으로 보낸다 (D-058)
    p_my_department: text(formData, "myDepartment") === "__none__" ? "" : text(formData, "myDepartment"),
    p_my_position: optional(formData, "position") ?? "",
    p_privacy_agreed: formData.get("privacy") === "on",
    p_terms_agreed: formData.get("terms") === "on",
  });
  if (error || !companyId) {
    // 사업자번호 확인 등으로 막혀도 적은 내용은 남긴다(D-155)
    const keep = ["companyName", "businessNumber", "name", "phone", "position"];
    return { error: messageForDbError(error), values: Object.fromEntries(keep.map((k) => [k, text(formData, k)])) };
  }
  // 운영자 디스코드(D-293): 회사 이름 + 링크만
  notifyOps({ kind: "signup", company: text(formData, "companyName"), companyId: String(companyId) });
  // 세무사무소 자료 제출 링크(D-332·D-333): 동의하면 사무소 연결(연결되면 DB가 3달 무료로). 실패해도 회사 등록은 그대로(일반 무료)
  const ref = cleanReferralCode(text(formData, "officeRef"));
  if (ref) {
    const { data: applied } = await supabase.rpc("apply_office_referral", { p_code: ref, p_connect: formData.get("connectOffice") === "on" });
    const a = applied as { office_id: string; connected: boolean } | null;
    if (a) await notifyOfficeReferral(a.office_id, text(formData, "companyName"), a.connected).catch(() => undefined);
    (await cookies()).delete(OFFICE_REF_COOKIE);
  }
  // 다음 단계: 회사 위치(선택, 2026-11-21) → 추천인·추천 회사(선택, 건너뛰면 관리자 홈) (D-147)
  redirect("/onboarding/location");
}

// 직원 가입: 공용 코드(승인 대기) 또는 개별 초대 토큰(즉시 활성) (D-042)
export async function joinAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const token = optional(formData, "token");
  const code = optional(formData, "code");
  const common = {
    p_name: text(formData, "name"),
    p_phone: text(formData, "phone"),
    p_department_id: text(formData, "departmentId"),
    p_position: optional(formData, "position") ?? "",
    p_employee_number: optional(formData, "employeeNumber") ?? "",
    p_vehicle_number: optional(formData, "vehicleNumber") ?? "",
    p_bank_name: optional(formData, "bankName") ?? "",
    p_account_number: optional(formData, "accountNumber") ?? "",
    p_account_holder: optional(formData, "accountHolder") ?? "",
    p_privacy_agreed: formData.get("privacy") === "on",
    p_terms_agreed: formData.get("terms") === "on",
    p_optional_agreed: formData.get("optional") === "on",
  };
  if (!common.p_department_id) return { error: messageForDbError({ message: "INVALID_DEPARTMENT" }) };
  // 입사일(D-240): 첫 출근한 날 — 연차 계산에 쓴다. 가입한 뒤에는 본인이 못 바꾸고 관리자가 사유를 적고 고친다
  const hireDate = text(formData, "hireDate");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hireDate) || hireDate > todayKst() || hireDate < "1950-01-01") return { error: "입사일(첫 출근한 날)을 넣어 주세요. 오늘 이후 날짜는 넣을 수 없어요." };

  if (token) {
    const { error } = await supabase.rpc("accept_invitation", { p_token: token, ...common });
    if (error) return { error: messageForDbError(error) };
    await supabase.rpc("set_my_hire_date", { p_date: hireDate });
    const { data } = await supabase.rpc("my_membership");
    const companyId = (data as { company_id?: string } | null)?.company_id;
    redirect(companyId ? `/workspace/${companyId}/employee` : "/onboarding");
  }

  if (!code) return { error: messageForDbError({ message: "INVALID_INVITE_CODE" }) };
  const { error } = await supabase.rpc("join_company", { p_code: code, ...common });
  if (error) return { error: messageForDbError(error) };
  await supabase.rpc("set_my_hire_date", { p_date: hireDate });
  redirect("/onboarding/pending");
}

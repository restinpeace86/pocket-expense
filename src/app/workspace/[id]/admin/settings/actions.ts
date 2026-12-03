"use server";

import { refresh } from "next/cache";
import { recordBusinessCheck } from "@/lib/business/record";
import { messageForDbError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../actions";

export type CompanySettingsInput = {
  name: string;
  businessNumber: string;
  mealLimitEnabled: boolean;
  mealLimitPerPerson: number;
  mealLimitMode: "split" | "notify";
  fuelEnabled: boolean;
  fuelRatePerKm: number;
  fuelRateMode: "fixed" | "opinet"; // 자차 유류비 계산 방식(D-117)
  perDiemEnabled: boolean; // 출장 일비(D-124)
  perDiemAmount: number;
  odometerPhotoRequired: boolean;
  claimDeadlineType: "none" | "end_of_month" | "days_after" | "next_month_day";
  claimDeadlineDays: number | null;
};

// 회사·정책 설정 저장 (spec/screens/admin-settings.md §1·§2). 검증·권한·사업자번호 재판정·정책 확인 시각은 DB의 update_company_settings가 한다(015, 019).
export async function saveCompanySettingsAction(input: CompanySettingsInput): Promise<ActionResult> {
  const supabase = await createClient();
  const businessNumber = input.businessNumber.replace(/\D/g, "");
  await recordBusinessCheck(supabase, businessNumber);
  const { error } = await supabase.rpc("update_company_settings", {
    p_name: input.name,
    p_business_number: businessNumber,
    p_meal_limit_per_person: input.mealLimitPerPerson,
    p_meal_limit_mode: input.mealLimitMode,
    p_fuel_rate_per_km: input.fuelRatePerKm,
    p_claim_deadline_type: input.claimDeadlineType,
    p_claim_deadline_days: input.claimDeadlineDays as number,
    p_meal_limit_enabled: input.mealLimitEnabled,
    p_fuel_enabled: input.fuelEnabled,
    p_odometer_photo_required: input.odometerPhotoRequired,
  });
  if (error) return { error: messageForDbError(error) };
  // 계산 방식은 따로 저장(관리자만, set_company_fuel_mode)
  const { error: modeError } = await supabase.rpc("set_company_fuel_mode", { p_mode: input.fuelRateMode === "opinet" ? "opinet" : "fixed" });
  if (modeError) return { error: messageForDbError(modeError) };
  // 출장 일비(관리자만, set_company_per_diem)
  const { error: perDiemError } = await supabase.rpc("set_company_per_diem", { p_enabled: input.perDiemEnabled, p_amount: input.perDiemEnabled ? input.perDiemAmount : 0 });
  if (perDiemError) return { error: messageForDbError(perDiemError) };
  refresh();
  return { error: null };
}

// 정산 지급일(D-330): 매월 N일(1~28) 또는 정하지 않음(null). 권한·범위 검사는 DB의 set_payout_day(179)
export async function setPayoutDayAction(day: number | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_payout_day", { p_day: (day ?? null) as unknown as number });
  if (error) return { error: messageForDbError(error) };
  refresh();
  return { error: null };
}

"use server";

import { refresh } from "next/cache";
import { messageForDbError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { bankChanged, type BankAccount } from "@/lib/employee/bank";
import { notifyBankChanged } from "@/lib/notify/bank-change";

// 내 정보 저장 — 검사(이름·휴대폰·계좌 모두/모두 비움·선택 동의)는 DB의 update_my_profile(036)이 한다
export async function updateMyProfileAction(input: {
  name: string;
  phone: string;
  position: string;
  employeeNumber: string;
  vehicleNumber: string;
  fuelType: "gasoline" | "diesel" | "lpg" | null; // 차량 유종(D-117)
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  optionalAgreed: boolean;
}): Promise<{ error: string | null }> {
  const supabase = await createClient();
  // 저장 전 계좌(D-329: 바뀌면 관리자에게 알림)
  const { data: auth } = await supabase.auth.getUser();
  const { data: me } = auth.user ? await supabase.from("members").select("id, company_id").eq("auth_user_id", auth.user.id).eq("status", "approved").maybeSingle() : { data: null };
  const { data: before } = me ? await supabase.from("member_bank_accounts").select("bank_name, account_number, account_holder").eq("member_id", me.id).maybeSingle() : { data: null };
  const { error } = await supabase.rpc("update_my_profile", {
    p_name: input.name,
    p_phone: input.phone,
    p_position: input.position,
    p_employee_number: input.employeeNumber,
    p_vehicle_number: input.vehicleNumber,
    p_bank_name: input.bankName,
    p_account_number: input.accountNumber,
    p_account_holder: input.accountHolder,
    p_optional_agreed: input.optionalAgreed,
  });
  if (error) return { error: messageForDbError(error) };
  const { error: fuelError } = await supabase.rpc("set_my_fuel_type", { p_fuel_type: (input.fuelType ?? null) as unknown as string /* 안 고르면 null = 휘발유로 계산 */ });
  if (fuelError) return { error: messageForDbError(fuelError) };
  // 처음 등록은 알리지 않고, 있던 계좌를 바꾸거나 지웠을 때만(D-329)
  const after: BankAccount | null = input.bankName.trim() || input.accountNumber.trim() || input.accountHolder.trim() ? { bank_name: input.bankName.trim(), account_number: input.accountNumber.trim(), account_holder: input.accountHolder.trim() } : null;
  if (me && before && bankChanged(before, after)) await notifyBankChanged({ companyId: me.company_id, memberId: me.id, name: input.name.trim(), after }).catch(() => undefined);
  refresh();
  return { error: null };
}

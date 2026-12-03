"use client";

import { Gift, X } from "lucide-react";
import { useActionState, useState, type KeyboardEvent } from "react";
import { createCompanyAction, type FormState } from "@/app/onboarding/actions";
import { guardedForm } from "@/lib/action-guard";

// 인터넷 끊김에도 화면 전체 오류 대신 안내 + 친 값 유지(비정상 사용 점검 2026-11-14)
const createCompanyActionSafe = guardedForm(createCompanyAction);
import { buttonPrimary, inputClass } from "@/components/ui/page-shell";
import { Field, FormError } from "./field";
import { ConsentSection } from "@/components/legal/consent-section";

const initial: FormState = { error: null };
// 본인 부서 "부서 없음"(대표·임원) 선택값 — 서버에서 빈 값으로 바꿔 보낸다 (D-058)
export const NO_DEPARTMENT = "__none__";

// 회사 생성 위저드 Step 2 (spec/screens/admin-onboarding.md)
export function CreateCompanyForm({ referral = null }: { referral?: { code: string; officeName: string } | null }) {
  const [state, formAction, pending] = useActionState(createCompanyActionSafe, initial);
  const [departments, setDepartments] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [myDepartment, setMyDepartment] = useState("");

  function addDraft() {
    const names = draft.split(",").map((d) => d.trim()).filter(Boolean);
    if (names.length === 0) return;
    setDepartments((prev) => [...prev, ...names.filter((n) => !prev.includes(n))].slice(0, 50));
    setDraft("");
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addDraft();
    }
  }
  function remove(name: string) {
    setDepartments((prev) => prev.filter((d) => d !== name));
    if (myDepartment === name) setMyDepartment("");
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {referral && (
        <div className="flex flex-col gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900" data-referral-box>
          <input type="hidden" name="officeRef" value={referral.code} />
          <p className="flex items-start gap-2 break-keep">
            <Gift className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <b>{referral.officeName}</b> 고객사로 시작해요. 이 사무소와 연결하면 <b>가입일부터 3달 무료</b>예요.
            </span>
          </p>
          <label className="flex items-start gap-2 break-keep">
            <input type="checkbox" name="connectOffice" defaultChecked className="mt-0.5 size-5 shrink-0" />
            <span>
              {referral.officeName}와(과) 연결해요
              <span className="block text-xs text-brand-800/80">연결하면 매달 마감 자료(승인된 장부·영수증)를 이 세무사무소가 볼 수 있어요. 나중에 [설정 › 회사 기본정보 › 세무사무소]에서 바꾸거나 끊을 수 있어요. 연결하지 않으면 첫 월말 마감까지 무료예요.</span>
            </span>
          </label>
        </div>
      )}
      <h2 className="text-lg font-semibold">회사 정보</h2>
      <Field label="회사명" required>
        <input name="companyName" defaultValue={state.values?.companyName} required maxLength={100} className={inputClass} placeholder="예: 포켓컴퍼니" />
      </Field>
      <Field label="사업자등록번호" required hint="숫자 10자리 (하이픈은 있어도 없어도 됩니다)">
        <input
          name="businessNumber"
          defaultValue={state.values?.businessNumber}
          required
          inputMode="numeric"
          pattern="[0-9]{3}-?[0-9]{2}-?[0-9]{5}"
          title="사업자등록번호 10자리를 입력해 주세요 (예: 123-45-67890)"
          className={inputClass}
          placeholder="123-45-67890"
        />
      </Field>
      <Field label="부서 목록" required hint="입력 후 Enter 또는 쉼표(,)로 추가 · 직원 가입 시 선택지가 됩니다">
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              className={inputClass}
              placeholder="예: 개발팀"
            />
            <button type="button" onClick={addDraft} className="min-h-11 shrink-0 rounded-xl border border-zinc-300 px-4 text-sm font-medium">
              추가
            </button>
          </div>
          {departments.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {departments.map((d) => (
                <li key={d} className="flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1 text-sm text-brand-800">
                  {d}
                  <input type="hidden" name="departments" value={d} />
                  <button type="button" onClick={() => remove(d)} aria-label={`${d} 삭제`} className="rounded-full p-1 hover:bg-brand-100">
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Field>

      <h2 className="pt-2 text-lg font-semibold">대표자 / 관리자 정보</h2>
      <Field label="이름" required>
        <input name="name" defaultValue={state.values?.name} required maxLength={50} className={inputClass} autoComplete="name" />
      </Field>
      <Field label="휴대폰 번호" required hint="결재 요청 알림톡을 받을 번호입니다">
        <input name="phone" defaultValue={state.values?.phone} required inputMode="tel" className={inputClass} placeholder="010-1234-5678" autoComplete="tel" />
      </Field>
      <Field label="본인 부서" required hint="대표·임원처럼 부서에 속하지 않으면 '부서 없음'을 고르세요">
        <select
          name="myDepartment"
          required
          value={myDepartment}
          onChange={(e) => setMyDepartment(e.target.value)}
          className={inputClass}
          disabled={departments.length === 0}
        >
          <option value="">{departments.length === 0 ? "먼저 부서를 추가하세요" : "선택하세요"}</option>
          <option value={NO_DEPARTMENT}>부서 없음 (대표·임원)</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </Field>
      <Field label="직급" hint="선택">
        <input name="position" defaultValue={state.values?.position} maxLength={50} className={inputClass} placeholder="예: 대표" />
      </Field>

      <ConsentSection />
      <FormError message={state.error} />
      <button type="submit" disabled={pending || departments.length === 0} className={buttonPrimary}>
        {pending ? "회사를 만드는 중..." : "회사 만들고 시작하기"}
      </button>
    </form>
  );
}

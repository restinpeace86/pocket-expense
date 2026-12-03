import { NextResponse, type NextRequest } from "next/server";
import { cleanReferralCode, OFFICE_REF_COOKIE, OFFICE_REF_MAX_AGE } from "@/lib/tax-office/referral";

// 소개 링크 [회사로 시작하기](D-332): 코드를 쿠키에 담고 로그인 → 회사 등록으로. 코드 확인은 회사 등록 화면·DB가 한다
export async function GET(request: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanReferralCode((await ctx.params).code);
  const res = NextResponse.redirect(new URL("/login?next=%2Fonboarding%2Fcreate-company", request.url));
  if (code) res.cookies.set(OFFICE_REF_COOKIE, code, { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: OFFICE_REF_MAX_AGE });
  return res;
}

import "server-only";
import webpush from "web-push";
import { configuredSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { fcmConfigured, sendFcm } from "./fcm";
import { deliverOnePerMember, devicesByMember, type DeviceResult } from "./one-device";

// 웹푸시 보내기 (D-116). 무료(VAPID) — 브라우저 회사(구글·애플·모질라)의 푸시 서버로 보낸다.
// - 키: NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT(운영 주소). 없으면 보내지 않고 0을 돌려준다.
// - 받는 사람 조회·기록은 service role로 하고, 부르는 쪽이 회사·권한을 먼저 확인한다.
// - 404·410(구독 끝남)이면 그 구독을 지운다. 같은 날 같은 리마인더는 push_logs로 한 번만.
// urgency: 채팅·회의 알림처럼 바로 봐야 하는 것은 "high"(휴대폰이 절전 중이어도 바로 깨워 보냄, D-214). 나머지는 "normal"
export type PushPayload = { title: string; body: string; url: string; tag?: string; urgency?: "high" | "normal" };
type Admin = NonNullable<ReturnType<typeof createAdminClient>>;
// vibrate: 그 기기의 [알림 올 때 소리·진동](D-214). false면 서비스 워커가 조용한 알림(배너만)으로 띄운다
type Sub = { id: string; member_id: string; endpoint: string; p256dh: string; auth: string; vibrate?: boolean };
const SUB_COLS = "id, member_id, endpoint, p256dh, auth, vibrate";

let configured: boolean | null = null;
export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || configuredSiteUrl() || "mailto:noreply@pocketexpense.app", pub, priv);
  return (configured = true);
}

// table: 회사 멤버 구독(push_subscriptions) / 세무사무소 구성원 구독(tax_office_push_subscriptions, D-168)
type SubTable = "push_subscriptions" | "tax_office_push_subscriptions";
async function sendAll(admin: Admin, subs: Sub[], payload: PushPayload, table: SubTable = "push_subscriptions"): Promise<{ sent: number; failed: number; byMember: Map<string, number> }> {
  const byMember = new Map<string, number>();
  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  const { urgency = "normal", ...rest } = payload;
  const loud = JSON.stringify({ ...rest, vibrate: true });
  const quiet = JSON.stringify({ ...rest, vibrate: false });
  // 한 번에 너무 많이 보내지 않게 20개씩
  for (let i = 0; i < subs.length; i += 20) {
    await Promise.all(
      subs.slice(i, i + 20).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, s.vibrate === false ? quiet : loud, { TTL: 60 * 60 * 24, urgency });
          sent++;
          byMember.set(s.member_id, (byMember.get(s.member_id) ?? 0) + 1);
        } catch (e) {
          failed++;
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) gone.push(s.id);
        }
      }),
    );
  }
  if (gone.length) await admin.from(table).delete().in("id", gone);
  const ok = subs.filter((s) => !gone.includes(s.id)).map((s) => s.id);
  if (ok.length && sent) await admin.from(table).update({ last_sent_at: new Date().toISOString() }).in("id", ok);
  return { sent, failed, byMember };
}

// ── 안드로이드 설치 앱(FCM, D-228) ────────────────────────────────────────────
type AppTok = { id: string; member_id: string; token: string; platform?: string | null };
async function sendApp(admin: Admin, toks: AppTok[], payload: PushPayload): Promise<{ sent: number; failed: number; byMember: Map<string, number> }> {
  const byMember = new Map<string, number>();
  let sent = 0;
  let failed = 0;
  if (!toks.length || !fcmConfigured()) return { sent, failed, byMember };
  const gone: string[] = [];
  for (let i = 0; i < toks.length; i += 20) {
    await Promise.all(
      toks.slice(i, i + 20).map(async (t) => {
        const r = await sendFcm(t.token, payload);
        if (r === "ok") {
          sent++;
          byMember.set(t.member_id, (byMember.get(t.member_id) ?? 0) + 1);
        } else {
          failed++;
          if (r === "gone") gone.push(t.id);
        }
      }),
    );
  }
  if (gone.length) await admin.from("push_app_tokens").delete().in("id", gone);
  const ok = toks.filter((t) => !gone.includes(t.id)).map((t) => t.id);
  if (ok.length && sent) await admin.from("push_app_tokens").update({ last_sent_at: new Date().toISOString() }).in("id", ok);
  return { sent, failed, byMember };
}

// 설치 앱이 있는 사람은 같은 휴대폰 크롬의 웹 알림을 건너뛴다(같은 알림 두 번 방지, D-228).
// 웹 구독이 어느 기기 것인지는 브라우저 정보로만 알 수 있어 "안드로이드 브라우저" 구독을 뺀다(PC 웹 알림은 그대로)
export function dropAndroidWeb<T extends { member_id: string; user_agent?: string | null }>(subs: T[], appMembers: Set<string>): T[] {
  return dropAppWeb(subs, { android: appMembers, ios: new Set() });
}
// D-259: 아이폰 설치 앱이 있는 사람은 아이폰(Safari 홈 화면) 웹 알림도 건너뛴다. 기기 종류별로 따로 본다
export function dropAppWeb<T extends { member_id: string; user_agent?: string | null }>(subs: T[], app: { android: Set<string>; ios: Set<string> }): T[] {
  return subs.filter((s) => {
    const ua = s.user_agent ?? "";
    return !((app.android.has(s.member_id) && /Android/i.test(ua)) || (app.ios.has(s.member_id) && /iPhone|iPad|iPod/i.test(ua)));
  });
}

async function sendBoth(admin: Admin, subs: (Sub & { user_agent?: string | null })[], toks: AppTok[], payload: PushPayload, appOf: AppTok[] = toks) {
  const on = fcmConfigured() ? appOf : [];
  const appMembers = { android: new Set(on.filter((t) => t.platform !== "ios").map((t) => t.member_id)), ios: new Set(on.filter((t) => t.platform === "ios").map((t) => t.member_id)) };
  const web = pushConfigured() ? await sendAll(admin, dropAppWeb(subs, appMembers), payload) : { sent: 0, failed: 0, byMember: new Map<string, number>() };
  const app = await sendApp(admin, toks, payload);
  const byMember = new Map(web.byMember);
  for (const [m, n] of app.byMember) byMember.set(m, (byMember.get(m) ?? 0) + n);
  return { sent: web.sent + app.sent, failed: web.failed + app.failed, byMember };
}
const anyConfigured = () => pushConfigured() || fcmConfigured();

// 특정 멤버들(같은 회사)에게. dedupe가 있으면 오늘 같은 알림을 이미 받은 멤버는 건너뛴다
export async function pushToMembers(
  companyId: string,
  memberIds: string[],
  payload: PushPayload,
  dedupe?: { kind: "deadline" | "approval_pending" | "closing"; ref: string },
): Promise<{ members: number; sent: number; failed: number; reached: string[]; targets: string[] }> {
  const admin = createAdminClient();
  if (!admin || !anyConfigured() || !memberIds.length) return { members: 0, sent: 0, failed: 0, reached: [], targets: [] };
  let targets = [...new Set(memberIds)];
  if (dedupe) {
    // 오늘 처음인 멤버만 남긴다(기록이 이미 있으면 건너뜀)
    const { data } = await admin
      .from("push_logs")
      .upsert(targets.map((m) => ({ company_id: companyId, member_id: m, kind: dedupe.kind, ref: dedupe.ref })), { onConflict: "member_id,kind,ref,sent_on", ignoreDuplicates: true })
      .select("member_id");
    targets = (data ?? []).map((r) => r.member_id).filter((x): x is string => !!x);
  }
  if (!targets.length) return { members: 0, sent: 0, failed: 0, reached: [], targets: [] };
  const [{ data: subs }, { data: toks }] = await Promise.all([
    admin.from("push_subscriptions").select(`${SUB_COLS}, user_agent`).eq("company_id", companyId).in("member_id", targets),
    admin.from("push_app_tokens").select("id, member_id, token, platform").eq("company_id", companyId).in("member_id", targets),
  ]);
  const r = await sendBoth(admin, (subs ?? []) as Sub[], (toks ?? []) as AppTok[], payload);
  return { members: r.byMember.size, sent: r.sent, failed: r.failed, reached: [...r.byMember.keys()], targets };
}

// 특정 멤버들(같은 회사)에게 사람마다 기기 하나로만(개선사항 1 — 세무 마감 알림이 브라우저마다 가던 문제).
// 대표 기기 = 설치 앱(최근 등록) → 웹 구독(최근 등록). 끝난 구독이면 지우고 다음 기기로. 구독 자체는 그대로 둔다
export async function pushToMembersOnce(companyId: string, memberIds: string[], payload: PushPayload): Promise<{ members: number; sent: number; failed: number; reached: string[] }> {
  const admin = createAdminClient();
  const ids = [...new Set(memberIds)];
  if (!admin || !anyConfigured() || !ids.length) return { members: 0, sent: 0, failed: 0, reached: [] };
  const [{ data: subs }, { data: toks }] = await Promise.all([
    pushConfigured() ? admin.from("push_subscriptions").select(`${SUB_COLS}, created_at`).eq("company_id", companyId).in("member_id", ids) : Promise.resolve({ data: [] as (Sub & { created_at: string })[] }),
    fcmConfigured() ? admin.from("push_app_tokens").select("id, member_id, token, platform, created_at").eq("company_id", companyId).in("member_id", ids) : Promise.resolve({ data: [] as (AppTok & { created_at: string })[] }),
  ]);
  const { urgency = "normal", ...rest } = payload;
  const r = await deliverOnePerMember(devicesByMember(ids, (subs ?? []) as (Sub & { created_at: string })[], (toks ?? []) as (AppTok & { created_at: string })[]), async (d): Promise<DeviceResult> => {
    if (d.kind === "app") return sendFcm(d.ref.token, payload);
    try {
      await webpush.sendNotification({ endpoint: d.ref.endpoint, keys: { p256dh: d.ref.p256dh, auth: d.ref.auth } }, JSON.stringify({ ...rest, vibrate: d.ref.vibrate !== false }), { TTL: 60 * 60 * 24, urgency });
      return "ok";
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      return code === 404 || code === 410 ? "gone" : "fail";
    }
  });
  const ids2 = (kind: "web" | "app", list: typeof r.sent) => list.filter((d) => d.kind === kind).map((d) => d.ref.id);
  const now = new Date().toISOString();
  await Promise.all([
    ids2("web", r.gone).length ? admin.from("push_subscriptions").delete().in("id", ids2("web", r.gone)) : null,
    ids2("app", r.gone).length ? admin.from("push_app_tokens").delete().in("id", ids2("app", r.gone)) : null,
    ids2("web", r.sent).length ? admin.from("push_subscriptions").update({ last_sent_at: now }).in("id", ids2("web", r.sent)) : null,
    ids2("app", r.sent).length ? admin.from("push_app_tokens").update({ last_sent_at: now }).in("id", ids2("app", r.sent)) : null,
  ]);
  return { members: r.reached.length, sent: r.sent.length, failed: r.failed, reached: r.reached };
}

// 회사 전체(사내 공지) — 그 회사 구독만
export async function pushToCompany(companyId: string, payload: PushPayload): Promise<{ sent: number; failed: number }> {
  const admin = createAdminClient();
  if (!admin || !anyConfigured()) return { sent: 0, failed: 0 };
  const [{ data: subs }, { data: toks }] = await Promise.all([
    admin.from("push_subscriptions").select(`${SUB_COLS}, user_agent`).eq("company_id", companyId),
    admin.from("push_app_tokens").select("id, member_id, token, platform").eq("company_id", companyId),
  ]);
  const r = await sendBoth(admin, (subs ?? []) as Sub[], (toks ?? []) as AppTok[], payload);
  return { sent: r.sent, failed: r.failed };
}

// 플랫폼 전체(앱 운영자 공지) — 모든 구독. url은 회사마다 다르므로 회사별로 나눠 보낸다
export async function pushToAll(payload: Omit<PushPayload, "url">, urlFor: (companyId: string) => string): Promise<{ sent: number; failed: number }> {
  const admin = createAdminClient();
  if (!admin || !anyConfigured()) return { sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  // 설치 앱 토큰(회사별) — 앱 있는 사람의 안드로이드 웹 구독은 sendBoth가 뺀다
  const toksBy = new Map<string, AppTok[]>();
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("push_app_tokens").select("id, member_id, token, company_id, platform").order("id").range(from, from + 999);
    if (!data?.length) break;
    for (const t of data) toksBy.set(t.company_id, [...(toksBy.get(t.company_id) ?? []), t]);
    if (data.length < 1000) break;
  }
  const done = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("push_subscriptions").select(`${SUB_COLS}, user_agent, company_id`).order("id").range(from, from + 999);
    if (!data?.length) break;
    const byCompany = new Map<string, Sub[]>();
    for (const s of data) byCompany.set(s.company_id, [...(byCompany.get(s.company_id) ?? []), s as Sub]);
    for (const [cid, subs] of byCompany) {
      // 앱 토큰은 회사당 한 번만(웹 구독이 1000개 넘어 여러 번 나뉘어도)
      const r = await sendBoth(admin, subs, done.has(cid) ? [] : (toksBy.get(cid) ?? []), { ...payload, url: urlFor(cid) }, toksBy.get(cid) ?? []);
      done.add(cid);
      sent += r.sent;
      failed += r.failed;
    }
    if (data.length < 1000) break;
  }
  // 웹 구독은 없고 앱만 있는 회사
  for (const [cid, toks] of toksBy) {
    if (done.has(cid)) continue;
    const r = await sendBoth(admin, [], toks, { ...payload, url: urlFor(cid) });
    sent += r.sent;
    failed += r.failed;
  }
  return { sent, failed };
}

// 세무사무소 구성원에게 (D-168). 부르는 쪽이 대상(담당 세무사·사무소 관리자)을 먼저 정한다
export async function pushToOfficeMembers(officeMemberIds: string[], payload: PushPayload): Promise<{ sent: number; failed: number }> {
  const admin = createAdminClient();
  if (!admin || !pushConfigured() || !officeMemberIds.length) return { sent: 0, failed: 0 };
  const { data } = await admin.from("tax_office_push_subscriptions").select("id, office_member_id, endpoint, p256dh, auth").in("office_member_id", [...new Set(officeMemberIds)]);
  const subs = (data ?? []).map((s) => ({ id: s.id, member_id: s.office_member_id, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }));
  const r = await sendAll(admin, subs, payload, "tax_office_push_subscriptions");
  return { sent: r.sent, failed: r.failed };
}

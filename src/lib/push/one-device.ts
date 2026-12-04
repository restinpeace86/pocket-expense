// 한 사람에게 기기 하나로만 보내기 (개선사항 1 — 세무 마감 알림 중복).
// 같은 사람이 여러 브라우저(삼성 인터넷·크롬 등)·설치 앱에서 알림을 켜 두면 구독이 여러 개라
// 기기마다 같은 알림이 갔다. 구독은 그대로 두고, 보낼 때 사람마다 대표 기기 하나만 고른다.
// 순서: 설치 앱(최근 등록 순) → 웹 구독(최근 등록 순). 앞 기기가 끝난 구독(gone)이거나 실패하면 다음 기기로.
export type DeviceResult = "ok" | "gone" | "fail";
export type Device<W, A> = { kind: "web"; member_id: string; ref: W } | { kind: "app"; member_id: string; ref: A };
type Row = { member_id: string; created_at?: string | null; id: string };

const newestFirst = (a: Row, b: Row) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || b.id.localeCompare(a.id);

export function devicesByMember<W extends Row, A extends Row>(memberIds: string[], web: W[], app: A[]): Map<string, Device<W, A>[]> {
  const out = new Map<string, Device<W, A>[]>();
  for (const m of new Set(memberIds)) {
    const apps = app.filter((t) => t.member_id === m).sort(newestFirst).map((ref) => ({ kind: "app" as const, member_id: m, ref }));
    const webs = web.filter((s) => s.member_id === m).sort(newestFirst).map((ref) => ({ kind: "web" as const, member_id: m, ref }));
    if (apps.length || webs.length) out.set(m, [...apps, ...webs]);
  }
  return out;
}

// 사람마다 보내질 때까지 기기를 차례로 시도한다 — 한 사람에게는 최대 1번
export async function deliverOnePerMember<W, A>(
  byMember: Map<string, Device<W, A>[]>,
  send: (d: Device<W, A>) => Promise<DeviceResult>,
): Promise<{ reached: string[]; sent: Device<W, A>[]; gone: Device<W, A>[]; failed: number }> {
  const reached: string[] = [];
  const sent: Device<W, A>[] = [];
  const gone: Device<W, A>[] = [];
  let failed = 0;
  await Promise.all(
    [...byMember].map(async ([m, devices]) => {
      for (const d of devices) {
        const r = await send(d).catch((): DeviceResult => "fail");
        if (r === "ok") {
          reached.push(m);
          sent.push(d);
          return;
        }
        failed++;
        if (r === "gone") gone.push(d);
      }
    }),
  );
  return { reached, sent, gone, failed };
}

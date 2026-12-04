import { beforeEach, describe, expect, it, vi } from "vitest";

// 개선사항 1 — 세무 마감 알림: cron이 다시 불리거나 동시에 두 번 돌아도 사람마다 하루 한 번
vi.mock("server-only", () => ({}));
const sent: { company: string; members: string[] }[] = [];
vi.mock("./server", () => ({
  pushToMembersOnce: vi.fn(async (company: string, members: string[]) => {
    sent.push({ company, members });
    return { members: members.length, sent: members.length, failed: 0, reached: members };
  }),
}));
vi.mock("@/lib/notify/card", () => ({ postNoticeCards: vi.fn(async () => 1) }));

// push_logs의 unique(member_id, kind, ref, sent_on) + ignoreDuplicates를 흉내 낸다
const logs = new Set<string>();
const targets = [
  { company_id: "c1", member_id: "m1", kind: "close_due", month: "2026-11", cutoff: "2026-12-02", due: "2026-12-04", pending: 0, hometax_missing: false, closed: false },
  { company_id: "c1", member_id: "m2", kind: "close_due", month: "2026-11", cutoff: "2026-12-02", due: "2026-12-04", pending: 0, hometax_missing: false, closed: false },
];
const fakeAdmin = {
  rpc: async () => ({ data: targets }),
  from: (table: string) => {
    if (table === "companies") return { select: () => ({ in: async () => ({ data: [{ id: "c1", name: "한빛" }] }) }) };
    return {
      upsert: (row: { member_id: string; kind: string; ref: string }) => ({
        select: async () => {
          const key = `${row.member_id}|${row.kind}|${row.ref}|2026-12-04`;
          if (logs.has(key)) return { data: [] };
          logs.add(key);
          return { data: [{ member_id: row.member_id }] };
        },
      }),
    };
  },
};
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => fakeAdmin }));

const { runClosingReminders } = await import("./closing");

describe("runClosingReminders", () => {
  beforeEach(() => {
    logs.clear();
    sent.length = 0;
  });

  it("사람마다 한 번씩, 한 사람씩 따로(기기 하나로 보내는 함수로)", async () => {
    const r = await runClosingReminders("2026-12-04");
    expect(r.pushed).toBe(2);
    expect(sent).toEqual([
      { company: "c1", members: ["m1"] },
      { company: "c1", members: ["m2"] },
    ]);
  });

  it("같은 날 다시 돌리면 보내지 않는다", async () => {
    await runClosingReminders("2026-12-04");
    const again = await runClosingReminders("2026-12-04");
    expect(again.pushed).toBe(0);
    expect(sent).toHaveLength(2);
  });

  it("동시에 두 번 돌아도(중복 cron·재시도) 사람마다 한 번", async () => {
    const [a, b] = await Promise.all([runClosingReminders("2026-12-04"), runClosingReminders("2026-12-04")]);
    expect(a.pushed + b.pushed).toBe(2);
    expect(sent.map((s) => s.members[0]).sort()).toEqual(["m1", "m2"]);
  });
});

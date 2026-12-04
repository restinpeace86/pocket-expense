import { describe, expect, it } from "vitest";
import { deliverOnePerMember, devicesByMember, type DeviceResult } from "./one-device";

// 개선사항 1 — 같은 사람이 여러 브라우저에서 알림을 켜 둬도 한 번만
const web = (id: string, member_id: string, created_at: string) => ({ id, member_id, created_at, endpoint: `https://push.example/${id}` });
const app = (id: string, member_id: string, created_at: string) => ({ id, member_id, created_at, token: `tok-${id}` });

describe("devicesByMember", () => {
  it("설치 앱 → 웹 구독, 각각 최근 등록 순", () => {
    const m = devicesByMember(["m1"], [web("chrome", "m1", "2026-11-01"), web("samsung", "m1", "2026-12-01")], [app("a-old", "m1", "2026-10-01"), app("a-new", "m1", "2026-11-15")]);
    expect(m.get("m1")!.map((d) => d.ref.id)).toEqual(["a-new", "a-old", "samsung", "chrome"]);
  });
  it("기기가 없는 사람은 빠지고, 다른 사람 기기는 섞이지 않는다", () => {
    const m = devicesByMember(["m1", "m2", "m3"], [web("s1", "m1", "2026-12-01"), web("s2", "m2", "2026-12-01"), web("x", "other", "2026-12-02")], []);
    expect([...m.keys()]).toEqual(["m1", "m2"]);
    expect(m.get("m1")!.map((d) => d.ref.id)).toEqual(["s1"]);
  });
});

describe("deliverOnePerMember", () => {
  const run = async (memberIds: string[], webs: ReturnType<typeof web>[], result: (id: string) => DeviceResult = () => "ok") => {
    const calls: string[] = [];
    const r = await deliverOnePerMember(devicesByMember(memberIds, webs, []), async (d) => {
      calls.push(d.ref.id);
      return result(d.ref.id);
    });
    return { r, calls };
  };

  it("같은 사람이 삼성 인터넷·크롬 두 브라우저에 구독 → 1번만(최근 구독)", async () => {
    const { r, calls } = await run(["m1"], [web("chrome", "m1", "2026-11-01"), web("samsung", "m1", "2026-12-01")]);
    expect(calls).toEqual(["samsung"]);
    expect(r.reached).toEqual(["m1"]);
    expect(r.sent).toHaveLength(1);
  });

  it("서로 다른 사람에게는 각각 1번씩", async () => {
    const { r, calls } = await run(["m1", "m2"], [web("a1", "m1", "2026-12-01"), web("a2", "m1", "2026-11-01"), web("b1", "m2", "2026-12-01"), web("b2", "m2", "2026-11-01")]);
    expect(calls.sort()).toEqual(["a1", "b1"]);
    expect(r.reached.sort()).toEqual(["m1", "m2"]);
  });

  it("대표 구독이 끝났으면(gone) 다음 구독으로 1번 — 끝난 구독은 지울 목록에", async () => {
    const { r, calls } = await run(["m1"], [web("chrome", "m1", "2026-11-01"), web("samsung", "m1", "2026-12-01"), web("old", "m1", "2026-10-01")], (id) => (id === "samsung" ? "gone" : "ok"));
    expect(calls).toEqual(["samsung", "chrome"]);
    expect(r.sent.map((d) => d.ref.id)).toEqual(["chrome"]);
    expect(r.gone.map((d) => d.ref.id)).toEqual(["samsung"]);
  });

  it("보내기 오류(예외)도 다음 기기로, 모두 실패하면 보낸 것 0", async () => {
    const r = await deliverOnePerMember(devicesByMember(["m1"], [web("a", "m1", "2026-12-01"), web("b", "m1", "2026-11-01")], []), async () => {
      throw new Error("network");
    });
    expect(r.sent).toHaveLength(0);
    expect(r.failed).toBe(2);
    expect(r.reached).toEqual([]);
  });
});

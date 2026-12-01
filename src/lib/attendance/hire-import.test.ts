import { describe, expect, it } from "vitest";
import { hireTemplateRows, parseHireDate, readHireRows } from "./hire-import";

const members = [
  { id: "m1", name: "김영업" },
  { id: "m2", name: "박개발" },
  { id: "m3", name: "이디자" },
  { id: "m4", name: "이디자" },
];
const today = "2026-12-01";

describe("입사일 엑셀 읽기(9-51)", () => {
  it("날짜 여러 모양", () => {
    expect(parseHireDate("2023-03-02")).toBe("2023-03-02");
    expect(parseHireDate("2023.3.2")).toBe("2023-03-02");
    expect(parseHireDate("2023. 3. 2.")).toBe("2023-03-02");
    expect(parseHireDate("2023/03/02")).toBe("2023-03-02");
    expect(parseHireDate("2023년 3월 2일")).toBe("2023-03-02");
    expect(parseHireDate("20230302")).toBe("2023-03-02");
    expect(parseHireDate(20230302)).toBe("2023-03-02");
    expect(parseHireDate(44987)).toBe("2023-03-02"); // 엑셀 일련번호
    expect(parseHireDate(new Date(2023, 2, 2))).toBe("2023-03-02");
    expect(parseHireDate("2023-02-30")).toBeNull();
    expect(parseHireDate("3월 2일")).toBeNull();
    expect(parseHireDate("")).toBeNull();
  });

  it("양식 = 머리글 + 직원마다 한 줄, 그대로 읽으면 빈 칸만", () => {
    const rows = hireTemplateRows(members);
    expect(rows[0]).toEqual(["직원 번호(지우지 마세요)", "이름", "입사일(예: 2023-03-02)"]);
    expect(readHireRows(rows, members, today)).toEqual({ dates: {}, problems: [], blank: 4 });
  });

  it("번호로 맞추고, 번호가 없으면 이름이 한 명일 때만", () => {
    const rows = [
      ["직원 번호(지우지 마세요)", "이름", "입사일(예: 2023-03-02)"],
      ["m1", "김영업", "2020.1.6"],
      ["", "박개발", 44987],
      ["m4", "이디자", "2024-07-01"],
      ["", "이디자", "2024-07-01"],
      ["", "최없음", "2024-07-01"],
      ["", "", ""],
    ];
    const r = readHireRows(rows, members, today);
    expect(r.dates).toEqual({ m1: "2020-01-06", m2: "2023-03-02", m4: "2024-07-01" });
    expect(r.problems.map((p) => [p.row, p.name])).toEqual([
      [5, "이디자"],
      [6, "최없음"],
    ]);
  });

  it("틀린 날짜·오늘 이후·두 번 나온 직원은 이유와 함께", () => {
    const rows = [
      ["이름", "입사일"],
      ["김영업", "내년"],
      ["박개발", "2027-01-01"],
      ["m3 아님", ""],
    ];
    const r = readHireRows(rows, members, today);
    expect(r.dates).toEqual({});
    expect(r.problems[0].reason).toContain("날짜를 읽지 못했어요");
    expect(r.problems[1].reason).toContain("오늘 이후");
    expect(r.blank).toBe(1);
    const dup = readHireRows(
      [
        ["이름", "입사일"],
        ["김영업", "2020-01-06"],
        ["김영업", "2021-01-06"],
      ],
      members,
      today,
    );
    expect(dup.dates).toEqual({ m1: "2020-01-06" });
    expect(dup.problems[0].reason).toContain("두 번");
  });

  it("양식이 다르면 안내", () => {
    expect(readHireRows([["a", "b"]], members, today).problems[0].reason).toContain("양식이 달라요");
  });
});

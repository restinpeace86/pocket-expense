// 입사일 엑셀로 한 번에(9-51, B-4 일부): [입사일 한 번에 넣기] 창에서 양식을 받아 채워 올리면 칸이 채워지고, 확인한 뒤 저장(저장은 기존 입사일 고치기 함수).
// 순수 함수 — 엑셀 읽기는 화면에서 xlsx로 줄 배열만 만들어 넘긴다. 맞추기: 직원 번호(양식에 들어 있음) → 없으면 같은 이름이 한 명일 때만
export const HIRE_SHEET_HEADERS = ["직원 번호(지우지 마세요)", "이름", "입사일(예: 2023-03-02)"] as const;

export type HireImportMember = { id: string; name: string };
export type HireImportProblem = { row: number; name: string; reason: string };
export type HireImportResult = { dates: Record<string, string>; problems: HireImportProblem[]; blank: number };

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
};

// 엑셀 날짜(Date · 일련번호) · 2023-03-02 · 2023.3.2 · 2023/03/02 · 20230302 · 2023년 3월 2일 → YYYY-MM-DD. 못 읽으면 null
export function parseHireDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // xlsx(cellDates)는 그 날 0시(현지)로 만든다 → 현지 날짜를 그대로
    return ymd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  }
  if (typeof v === "number" && Number.isFinite(v)) {
    if (v >= 19000101 && v <= 21001231 && Number.isInteger(v)) return ymd(Math.floor(v / 10000), Math.floor(v / 100) % 100, v % 100);
    if (v > 0 && v < 80000) {
      const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000); // 엑셀 일련번호(1900 날짜 체계)
      return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
    }
    return null;
  }
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  return null;
}

const cellText = (v: unknown) => (v == null ? "" : String(v).trim());
const norm = (s: string) => s.replace(/\s+/g, "");

// rows = 시트의 줄(첫 줄은 머리글). members = 입사일을 넣을 직원(지금 창에 보이는 직원). today = YYYY-MM-DD
export function readHireRows(rows: unknown[][], members: HireImportMember[], today: string): HireImportResult {
  const head = rows.findIndex((r) => r.some((c) => norm(cellText(c)).startsWith("이름")) && r.some((c) => norm(cellText(c)).startsWith("입사일")));
  if (head < 0) return { dates: {}, problems: [{ row: 0, name: "", reason: "양식이 달라요. [양식 받기]로 받은 파일에 채워 주세요." }], blank: 0 };
  const cols = rows[head].map((c) => norm(cellText(c)));
  const idCol = cols.findIndex((c) => c.startsWith("직원번호"));
  const nameCol = cols.findIndex((c) => c.startsWith("이름"));
  const dateCol = cols.findIndex((c) => c.startsWith("입사일"));
  const byId = new Map(members.map((m) => [m.id, m]));
  const byName = new Map<string, HireImportMember[]>();
  for (const m of members) byName.set(norm(m.name), [...(byName.get(norm(m.name)) ?? []), m]);

  const dates: Record<string, string> = {};
  const problems: HireImportProblem[] = [];
  let blank = 0;
  for (let i = head + 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const name = cellText(r[nameCol]);
    const id = idCol >= 0 ? cellText(r[idCol]) : "";
    const raw = r[dateCol];
    if (!name && !id) continue; // 빈 줄
    const row = i + 1; // 엑셀 줄 번호
    if (raw == null || cellText(raw) === "") {
      blank++;
      continue; // 모르는 직원은 비워 둬도 됨
    }
    let m = id ? byId.get(id) : undefined;
    if (!m) {
      const same = byName.get(norm(name)) ?? [];
      if (same.length > 1) {
        problems.push({ row, name, reason: "같은 이름이 여러 명이에요. 양식의 직원 번호를 지우지 말고 다시 올려 주세요." });
        continue;
      }
      m = same[0];
    }
    if (!m) {
      problems.push({ row, name, reason: "이 창의 직원 목록에 없어요(이미 입사일이 있거나 퇴사한 직원일 수 있어요)." });
      continue;
    }
    const date = parseHireDate(raw);
    if (!date) {
      problems.push({ row, name: m.name, reason: `날짜를 읽지 못했어요(${cellText(raw)}). 2023-03-02처럼 넣어 주세요.` });
      continue;
    }
    if (date > today) {
      problems.push({ row, name: m.name, reason: `오늘 이후 날짜예요(${date}).` });
      continue;
    }
    if (date < "1950-01-01") {
      problems.push({ row, name: m.name, reason: `날짜를 확인해 주세요(${date}).` });
      continue;
    }
    if (dates[m.id] && dates[m.id] !== date) {
      problems.push({ row, name: m.name, reason: "같은 직원이 두 번 있어요. 위쪽 줄 날짜를 썼어요." });
      continue;
    }
    dates[m.id] = date;
  }
  return { dates, problems, blank };
}

// 양식 줄: 머리글 + 직원마다 한 줄(입사일 칸 비움)
export function hireTemplateRows(members: HireImportMember[]): string[][] {
  return [[...HIRE_SHEET_HEADERS], ...members.map((m) => [m.id, m.name, ""])];
}

// Server-only build input. No Appwrite SDK, credentials or raw database rows in the client.
import { readFileSync } from "node:fs";
import type { Snapshot, Contest } from "../../scripts/catalog";
import { demo } from "./demo";

export const production = process.env.CONTESTS_MODE === "production";
export const realData = production || process.env.CONTESTS_MODE === "preview";

function readSnapshot(): Snapshot {
  const data = JSON.parse(readFileSync(".data/catalog.json", "utf8")) as Snapshot;
  if (data.schemaVersion !== 1 || !data.contests?.length || !data.runId || data.runId === demo.runId
    || !Number.isFinite(Date.parse(data.generatedAt)) || !Number.isFinite(Date.parse(data.staleAfter)))
    throw new Error("Missing or invalid production snapshot.");
  const ids = new Set<string>();
  for (const { id, title } of data.contests) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(id) || id === "demo-bridge" || !title || ids.has(id.toLowerCase()))
      throw new Error("Missing or duplicate contest identity in snapshot.");
    ids.add(id.toLowerCase());
  }
  return data;
}

export const snapshot = realData ? readSnapshot() : demo;
export const contests = snapshot.contests.toSorted((a, b) =>
  (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.title.localeCompare(b.title,"ru") || a.id.localeCompare(b.id,"en"),
);

export function safeURL(raw: string): string | undefined {
  try {
    const url = new URL(raw);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* missing/invalid: no link */ }
}
export const contestPath = (contest: Pick<Contest,"id">) => `/contests/${contest.id}/`;
export const formatDay = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", {
  day:"numeric", month:"long", year:"numeric", timeZone:"UTC",
}).replace(/\s*г\.$/, "");

export function gradeLabel(grades: number[]): string {
  const ordered = [...new Set(grades)].sort((a,b) => a - b);
  if (!ordered.length) return "Класс уточняется";
  const first = ordered[0], last = ordered[ordered.length - 1];
  if (first === last) return first + " класс";
  const all = last - first + 1 === ordered.length;
  return (all ? first + "–" + last : ordered.join(", ")) + " классы";
}

const snapshotDay = new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Moscow"}).format(new Date(snapshot.generatedAt));
// A snapshot can include records checked on different dates. Never infer a
// verification date from the nightly export, a future date or an invalid day.
export const lastVerification = contests.map(c=>c.verifiedAt).filter(day => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > snapshotDay || !Number.isFinite(Date.parse(day))) return false;
  return new Date(day).toISOString().slice(0,10) === day;
}).sort().at(-1);
// The validated snapshot owns the classification; never derive it from a text field.
export function benefitGroup(c: Contest): string[] {
  return c.benefits.map(b => b.type);
}
export function benefitLabel(c: Contest) {
  const tags = benefitGroup(c);
  if (tags.includes("unknown") || !tags.length) return "Уточнить в вузе";
  if (tags.includes("points") && tags.some(t => t === "bvi" || t === "ege100")) return "Несколько вариантов";
  if (tags.includes("points")) return "Дополнительные баллы";
  return "Особые права";
}
export function summary(c: Contest) {
  const deadlines = c.stages.map(s => s.applicationDeadlineIso).filter(Boolean).sort();
  const next = deadlines.find(day => day >= snapshotDay);
  const recent = deadlines.at(-1);
  const deadline = next || recent || "";
  const pending = c.stages.some(s => s.applicationDeadline && !s.applicationDeadlineIso);
  return {
    id: c.id, title: c.title, organizer: c.organizer, path: contestPath(c),
    grades: c.grades, gradeLabel: gradeLabel(c.grades), profile: c.sections.map(s=>s.name).filter(Boolean),
    universities: c.universities.map(({id,name})=>({id,name})),
    benefits: benefitGroup(c),
    subtitle: realData ? "" : c.regulations,
    benefit: benefitLabel(c),
    points: realData ? "" : c.benefitPoints, next: next || "", deadline,
    deadlineLabel: deadline ? formatDay(deadline) : pending ? "Уточнить сроки" : "Нет точной даты",
    level: c.level,
  };
}
export type Card = ReturnType<typeof summary>;

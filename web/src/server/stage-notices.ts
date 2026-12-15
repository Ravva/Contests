import type { Contest, DocumentLink } from "./types";

type Notice = { baseline: string; date: string; label: string; details: string };

function calendarDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function publicText(value: unknown, limit: number): value is string {
  return typeof value === "string" && !!value.trim() && value.length <= limit &&
    !/[<>\p{Cc}\p{Cf}]/u.test(value);
}

// Only a dedicated, attributed notice can correct the action and date.
// Never render free-form descriptions, or attach a notice by array position.
function parseNotice(doc: DocumentLink, officialUrl: string): Notice | undefined {
  if (doc.type !== "stage_notice" || doc.description.length > 4096) return;
  try {
    const source = new URL(doc.url);
    if (source.protocol !== "https:" || source.username || source.password ||
        source.origin !== new URL(officialUrl).origin) return;
    const data = JSON.parse(doc.description);
    if (data?.v !== 1 || Object.keys(data).length !== 5 ||
        !calendarDay(data.baseline) || !calendarDay(data.date) ||
        !publicText(data.label, 64) || !publicText(data.details, 500)) return;
    return {baseline: data.baseline, date: data.date, label: data.label, details: data.details};
  } catch { /* Invalid notices leave the original stage unchanged. */ }
}

export function publicStages({stages, documents, officialUrl}: Pick<Contest, "stages" | "documents" | "officialUrl">) {
  const notices = documents.map(doc => parseNotice(doc, officialUrl)).filter(n => n !== undefined);
  return stages.map(stage => {
    const base = stage.applicationDeadlineIso;
    const matches = notices.filter(n => n.baseline === base);
    const notice = matches.length === 1 && stages.filter(s => s.applicationDeadlineIso === base).length === 1
      ? matches[0] : undefined;
    return {stage, date: notice?.date ?? base, notice};
  });
}

// Public projection, independent of transport. Only the keys below are requested from Appwrite.
export const columns = {
  contests: [
    "title", "organizer", "level", "tags", "rank", "official_url", "verification",
    "important_note", "regulations_text", "benefit_scope", "benefit_points",
    "bonus_summary", "list_669", "list_521", "universities.$id",
  ],
  universities: ["name", "city", "profile", "admission_rules_summary", "rules_url"],
  contest_stages: [
    "contest_id.$id", "application_start_date", "application_deadline", "approval_deadline",
    "final_conference_date", "final_conference_location", "stages_description",
  ],
  sections: ["contest_id.$id", "name", "target_grades", "section_documentation"],
  resources: ["contest_id.$id", "url", "name", "type", "description"],
};

export function check(value, message) {
  if (!value) throw new Error(message);
}

export function asId(value) {
  check(typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,35}$/.test(value), "Invalid row ID");
  return value;
}

function text(raw, required = false) {
  if (raw == null && !required) return "";
  check(typeof raw === "string", "Expected a text field");
  const value = raw.trim();
  check(!required || value.length > 0, "Empty required label");
  check(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value), "Unexpected control character");
  check(!/<(?:!--|\/?[a-z][\w:-]*(?=[\s/>]))[^<>]*>/i.test(value), "Unexpected HTML in catalog text");
  return value;
}

// Drop narrowly recognised process annotations, not the season, caveats or failed check.
function publicNote(raw) {
  const clean = text(raw)
    .replace(/Данные application_\* сезона \d{4}\/\d{2,4} очищены\s*—\s*н\/д/giu,
      "Сроки подачи заявки не указаны")
    .replace(/Данные application_\* сезона \d{4}\/\d{2,4} очищены\./giu, "")
    .replace(/Даты сверены \d{2}\.\d{2}\.\d{4}\s*[—–-]\s*подтверждены без изменений\.?$/iu, "")
    .replace(/\s+ни напрямую, ни через прокси/giu, " при проверке")
    .replace(/\s+через прокси(?= недоступен)/giu, " при проверке")
    .replace(/\s+через прокси(?=[\s;,.):]|$)/giu, "")
    .trim();
  check(!/\bapplication_\*/i.test(clean), "Unrecognised internal annotation");
  return clean;
}

function link(raw) {
  const value = text(raw);
  if (!value) return "";
  let url;
  try { url = new URL(value); } catch { throw new Error("Invalid source URL"); }
  check(["https:", "http:"].includes(url.protocol) && !url.username && !url.password,
    "Unsafe source URL");
  check(![...url.searchParams.keys()].some(k =>
    /^(?:api[_-]?key|token|access[_-]?token|secret|password|signature|x-amz-signature)$/i.test(k)),
  "Private URL parameters are not public sources");
  return url.href;
}

/** Never promote a range, an invalid calendar day or a month-only value to a deadline. */
export function isoDay(value) {
  const iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  const local = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
  if (!iso && !local) return "";
  const day = iso ? iso[0] : [local[3], local[2].padStart(2, "0"), local[1].padStart(2, "0")].join("-");
  const parsed = new Date(day + "T00:00:00Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day ? day : "";
}

const ascendingGrades = grades => [...new Set(grades)].sort((a, b) => a - b);

/** Read only unambiguous school grades. Do not treat years of vocational study as grades. */
export function schoolGrades(raw) {
  const grades = [];
  for (const part of raw.toLocaleLowerCase("ru").split(/[;\n]/)) {
    const clause = part.trim().replace(/[–—−‑‐]/g, "-");
    const match = /^(?:(?:школьники|junior|юниоры)\s+)?(\d{1,2}(?:\s*-\s*\d{1,2})?(?:\s*,\s*\d{1,2}(?:\s*-\s*\d{1,2})?)*)(?:\s*класс(?:а|ы|ов|ах)?(?:\s+и\s+студенты(?:\s+спо)?)?)?$/.exec(clause);
    if (!match) continue;
    for (const group of match[1].split(",")) {
      const [from, to = from] = group.split("-").map(Number);
      if (from >= 1 && from <= to && to <= 11) {
        for (let grade = from; grade <= to; grade++) grades.push(grade);
      }
    }
  }
  return ascendingGrades(grades);
}

function section(row) {
  const targetGrades = text(row.target_grades);
  return {
    name: text(row.name, true), targetGrades, grades: schoolGrades(targetGrades),
    description: text(row.section_documentation),
  };
}

function stage(row) {
  const applicationStartDate = text(row.application_start_date);
  const applicationDeadline = text(row.application_deadline);
  const approvalDeadline = text(row.approval_deadline);
  const finalConferenceDate = text(row.final_conference_date);
  return {
    applicationStartDate, applicationDeadline, approvalDeadline, finalConferenceDate,
    finalConferenceLocation: text(row.final_conference_location),
    description: publicNote(row.stages_description),
    applicationStartDateIso: isoDay(applicationStartDate),
    applicationDeadlineIso: isoDay(applicationDeadline),
    approvalDeadlineIso: isoDay(approvalDeadline),
    finalConferenceDateIso: isoDay(finalConferenceDate),
  };
}

function university(row) {
  return {
    id: asId(row.$id), name: text(row.name, true), profile: text(row.profile), city: text(row.city),
    rulesSummary: publicNote(row.admission_rules_summary), rulesUrl: link(row.rules_url),
  };
}

function documentLink(row) {
  return {
    title: text(row.name, true), type: text(row.type),
    url: link(row.url), description: text(row.description),
  };
}

const labels = {
  bvi: "Особое право или 100 баллов",
  ege100: "100 баллов ЕГЭ",
  points: "Дополнительные баллы",
};

function benefits(tags, description, points) {
  // The source tag "bvi" combines special rights; do not infer a specific right from prose.
  // An explicit disagreement suppresses categorisation; never upgrade it to another benefit.
  if (tags.includes("points") && !tags.includes("bvi") && !tags.includes("ege100")
      && /^(?:БВИ(?:\s|[.,;:/]|$)|100\s+баллов\s+(?:ЕГЭ|ДВИ))/iu.test(points)) {
    return [{
      type: "unknown", label: "Условия требуют сверки",
      description: "Вид льготы и её описание расходятся. Сверьте условия с правилами приёма вуза.",
    }];
  }
  const list = Object.entries(labels).filter(([type]) => tags.includes(type))
    .map(([type, label]) => ({ type, label, description }));
  return list.length ? list : [{ type: "unknown", label: "Условия уточняются", description }];
}

function asRelation(item) {
  return asId(typeof item === "string" ? item : item?.$id);
}

function group(rows, parents, transform) {
  const result = new Map();
  for (const row of rows) {
    const key = asRelation(row.contest_id);
    check(parents.has(key), "Orphaned contest reference");
    if (!result.has(key)) result.set(key, []);
    result.get(key).push(transform(row));
  }
  return result;
}

const collate = new Intl.Collator("ru", { numeric: true });

/**
 * @returns {import("./catalog").Snapshot}
 */
export function makeSnapshot(data, runId, generatedAt) {
  check(typeof runId === "string" && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(runId), "Invalid run ID");
  check(typeof generatedAt === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(generatedAt)
    && isoDay(generatedAt.slice(0, 10)) && Number.isFinite(Date.parse(generatedAt)), "Expected a valid UTC time");
  for (const source of Object.keys(columns)) {
    const rows = data[source];
    check(Array.isArray(rows) && rows.length, "Empty or missing table: " + source);
    check(new Set(rows.map(r => asId(r.$id))).size === rows.length, "Duplicate ID in " + source);
  }

  const parents = new Set(data.contests.map(c => c.$id));
  // These IDs become public URL segments and directory names, including on Windows.
  check(new Set([...parents].map(id => id.toLowerCase())).size === parents.size,
    "Contest IDs collide on a case-insensitive filesystem");
  for (const id of parents) {
    check(!/\.$/.test(id) && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(id), "Unsafe route segment");
  }

  const universities = new Map(data.universities.map(row => [row.$id, university(row)]));
  const stages = group(data.contest_stages, parents, stage);
  const documents = group(data.resources, parents, documentLink);
  const sections = group(data.sections, parents, section);
  const contests = data.contests.map(row => {
    const id = row.$id;
    const tracks = sections.get(id) ?? [];
    const tags = row.tags ?? [];
    check(Array.isArray(tags) && tags.every(t => typeof t === "string"), "Invalid contest tags");
    const allowedTags = [...new Set(tags.filter(t => Object.hasOwn(labels, t) || t === "junior"))];
    const linked = row.universities;
    check(Array.isArray(linked), "Missing universities relationship");
    const universityIds = [...new Set(linked.map(asRelation))];
    const verification = publicNote(row.verification);
    const checked = /^Проверено\s+(\d{1,2}\.\d{1,2}\.\d{4})(?=\s|[:,.;]|$)/iu.exec(verification);
    const bonusSummary = publicNote(row.bonus_summary);
    const benefitPoints = text(row.benefit_points);
    const benefitList = benefits(allowedTags, bonusSummary, benefitPoints);
    check(row.rank == null || Number.isSafeInteger(row.rank), "Invalid ranking");
    return {
      id, title: text(row.title, true), organizer: text(row.organizer), level: text(row.level),
      rank: row.rank ?? null, tags: benefitList[0].type === "unknown"
        ? allowedTags.filter(t => t === "junior") : allowedTags,
      grades: ascendingGrades(tracks.flatMap(track => track.grades)),
      benefits: benefitList, bonusSummary,
      benefitPoints, benefitScope: publicNote(row.benefit_scope),
      officialUrl: link(row.official_url), importantNote: publicNote(row.important_note),
      regulations: publicNote(row.regulations_text), list669: text(row.list_669), list521: text(row.list_521),
      verification, verifiedAt: checked ? isoDay(checked[1]) : "",
      universities: universityIds.map(key => {
        check(universities.has(key), "Orphaned university reference");
        return universities.get(key);
      }).sort((a, b) => collate.compare(a.name, b.name)),
      sections: tracks, stages: stages.get(id) ?? [], documents: documents.get(id) ?? [],
    };
  });

  contests.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity)
    || collate.compare(a.title, b.title) || collate.compare(a.id, b.id));

  return {
    schemaVersion: 1, runId, generatedAt: new Date(generatedAt).toISOString(),
    staleAfter: new Date(Date.parse(generatedAt) + 48 * 3600_000).toISOString(), contests,
  };
}

export function counts(snapshot) {
  const all = snapshot.contests;
  return {
    contests: all.length,
    linkedUniversities: new Set(all.flatMap(c => c.universities.map(u => u.id))).size,
    stages: all.reduce((n, c) => n + c.stages.length, 0),
    sections: all.reduce((n, c) => n + c.sections.length, 0),
    documents: all.reduce((n, c) => n + c.documents.length, 0),
  };
}

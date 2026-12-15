import { test, expect } from "@playwright/test";
import { publicStages } from "../src/server/stage-notices";
import type { Stage } from "../src/server/types";

const officialUrl = "https://organizer.test/";
const data = {v:1, baseline:"2026-11-08", date:"2027-01-10", label:"Видеовизитка", details:"Загрузите проект."};
const doc = {type:"stage_notice", title:"Условия", url:officialUrl+"faq", description:JSON.stringify(data)};
const stage = {applicationDeadlineIso:data.baseline, finalConferenceDateIso:"2027-04-10"} as Stage;
const input = {officialUrl, stages:[stage], documents:[doc]};

test("a dated public notice corrects just its stage and keeps the original fields intact", () => {
  const other = {...stage, applicationDeadlineIso:"2027-03-05"};
  const [first, second] = publicStages({...input, stages:[other, stage]});
  expect(first).toEqual({stage:other, date:other.applicationDeadlineIso, notice:undefined});
  expect(second).toEqual({stage, date:data.date, notice:{
    baseline:data.baseline, date:data.date, label:data.label, details:data.details,
  }});
  expect(second.stage.applicationDeadlineIso).toBe(data.baseline);
  expect(second.stage.finalConferenceDateIso).toBe("2027-04-10");
});

test("do not infer dates from editorial text, stale, untrusted or ambiguous notices", () => {
  for (const invalid of [
    {...doc, type:"note"}, {...doc, description:"Редактору: уточнить"},
    {...doc, url:"https://organizer.test.other.test/"}, {...doc, url:"http://organizer.test/"},
    ...[{v:2}, {extra:"metadata"}, {baseline:"2026-11-09"}, {date:"2027-02-29"},
        {details:"<br>"}, {details:" "}, {details:"2".repeat(501)}, {label:"x".repeat(65)}]
      .map(overrides => ({...doc, description:JSON.stringify({...data, ...overrides})})),
  ]) {
    expect(publicStages({...input, documents:[invalid]})[0]).toEqual({stage, date:data.baseline, notice:undefined});
  }
  expect(publicStages({...input, documents:[doc, doc]})[0].notice).toBeUndefined();
  expect(publicStages({...input, stages:[stage, stage]}).every(s => !s.notice)).toBe(true);
});

import type { Snapshot } from "../../scripts/catalog";

/** Intentionally synthetic; never append this item to a public build. */
export const demo: Snapshot = {
  schemaVersion: 1,
  runId: "demo-2026",
  generatedAt: "2026-12-12T08:00:00.000Z",
  staleAfter: "2026-12-14T08:00:00.000Z",
  contests: [{
    id: "demo-bridge",
    title: "Мост будущего",
    organizer: "Учебное бюро «Пролёт»",
    level: "Учебный пример",
    tags: ["points"],
    rank: 1,
    officialUrl: "",
    grades: [8, 9, 10, 11],
    verification: "Вымышленный пример. Настоящих правил, регистрации и официальных источников нет.",
    verifiedAt: "",
    importantNote: "Это не поступление без вступительных испытаний (БВИ) и не 100 баллов ЕГЭ.",
    regulations: "Соберите мост из деревянных реек и проверьте, какую нагрузку он выдержит.",
    benefitScope: "В этом примере победа учитывается только на программе «Строительство» при поступлении в 2027 году.",
    benefitPoints: "+3 балла",
    bonusSummary: "Условный технический университет в учебном примере добавляет победителю 3 балла за индивидуальные достижения.",
    list669: "",
    list521: "",
    benefits: [{ type: "points", label: "Дополнительные баллы", description: "" }],
    universities: [{
      id: "demo-university", name: "Условный технический университет",
      profile: "Инженерия", city: "", rulesUrl: "", rulesSummary: "Учебный вуз. Официальных правил нет.",
    }],
    sections: [{
      name: "Строительство", grades: [8,9,10,11], targetGrades: "8–11 классы",
      description: "Нужны чертёж и расчёт прочности. Жюри сравнит отношение предельной нагрузки к массе конструкции.",
    }],
    stages: [{
      applicationStartDate: "", applicationStartDateIso: "",
      applicationDeadline: "2027-02-12", applicationDeadlineIso: "2027-02-12",
      approvalDeadline: "", approvalDeadlineIso: "",
      finalConferenceDate: "2027-03-06", finalConferenceDateIso: "2027-03-06",
      finalConferenceLocation: "", description: "Сезон 2026/27. Сначала заявка и чертёж, затем испытание модели.",
    }],
    documents: [],
  }],
};

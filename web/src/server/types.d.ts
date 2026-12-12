/** Public data contract. Never serialise raw Appwrite responses to the site. */
export interface Snapshot {
  schemaVersion: 1;
  runId: string;
  /** Source completion time (or explicit manual snapshot), UTC. */
  generatedAt: string;
  staleAfter: string;
  contests: Contest[];
}

export interface Benefit {
  /** "bvi" is the source's combined special rights / exam credit filter. */
  type: "bvi" | "points" | "ege100" | "unknown";
  label: string;
  description: string;
}

export interface University {
  id: string;
  name: string;
  profile: string;
  city: string;
  rulesSummary: string;
  rulesUrl: string;
}

export interface Section {
  name: string;
  grades: number[];
  targetGrades: string;
  description: string;
}

export interface Stage {
  /** Raw values may be empty, ranges or explanatory prose. */
  applicationStartDate: string;
  applicationDeadline: string;
  approvalDeadline: string;
  finalConferenceDate: string;
  finalConferenceLocation: string;
  description: string;
  /** An unambiguous single calendar day (YYYY-MM-DD), otherwise "". */
  applicationStartDateIso: string;
  applicationDeadlineIso: string;
  approvalDeadlineIso: string;
  finalConferenceDateIso: string;
}

export interface DocumentLink {
  url: string;
  title: string;
  type: string;
  description: string;
}

export interface Contest {
  id: string;
  title: string;
  organizer: string;
  level: string;
  tags: string[];
  grades: number[];
  rank: number | null;
  officialUrl: string;
  verification: string;
  /** Day of the last reported check, not a guarantee of accuracy. */
  verifiedAt: string;
  importantNote: string;
  regulations: string;
  benefitScope: string;
  benefitPoints: string;
  bonusSummary: string;
  list669: string;
  list521: string;
  benefits: Benefit[];
  universities: University[];
  sections: Section[];
  stages: Stage[];
  documents: DocumentLink[];
}

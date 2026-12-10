/** A newsletter issue as the research agent writes it (see ISSUE_SCHEMA in ai/research.ts). */
export type IssueKind = "weekly" | "daily" | "special";

export interface IssueSection {
  id: "market" | "flows" | "movers" | "news" | "macro" | "sectors";
  title: string;
  paragraphs: string[];
  bullets: string[];
}

export interface Issue {
  subject: string;
  preheader: string;
  greeting: string;
  asOf: string;
  tldr: string[];
  sections: IssueSection[];
  tables: { title: string; headers: string[]; rows: string[][] }[];
  spotlight: {
    symbol: string; name: string; why: string; facts: string[];
    scenarios: { label: string; trigger: string; invalidation: string }[];
    risks: string[];
  }[];
  calendar: { date: string; event: string }[];
  lesson: { title: string; body: string };
  risks: string[];
  sources: { title: string; publisher: string; date: string; url: string }[];
}

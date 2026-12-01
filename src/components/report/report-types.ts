import type { Period } from "@/modules/dashboard/period/period-analysis";

export type ReportScope = "overall" | "company" | "all";

export interface ReportConfig {
  period: Period;
  scope: ReportScope;
  /** Used when scope is "company". */
  company: string | null;
  sections: {
    statistics: boolean;
    tables: boolean;
    monthly: boolean;
    insights: boolean;
    dataQuality: boolean;
  };
}

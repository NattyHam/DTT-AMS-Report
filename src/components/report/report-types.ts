import type { Period } from "@/modules/dashboard/period/period-analysis";
import type { StatusView } from "@/modules/data-quality/carry-over";

export type ReportScope = "overall" | "company" | "all";

export interface ReportConfig {
  period: Period;
  scope: ReportScope;
  /** Used when scope is "company". */
  company: string | null;
  /**
   * For defects carried over between monthly files: the status their own month's report had,
   * or the latest one. Absent in reports saved before this existed (= "latest").
   */
  statusView?: StatusView;
  sections: {
    statistics: boolean;
    tables: boolean;
    monthly: boolean;
    insights: boolean;
    dataQuality: boolean;
  };
}

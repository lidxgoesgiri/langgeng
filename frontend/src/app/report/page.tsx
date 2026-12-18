import type { Metadata } from "next";

import { ReportView } from "@/components/report-view";

export const metadata: Metadata = {
  title: "Report",
  description: "Signed Markdown report of the retention analysis.",
};

export default function ReportPage() {
  return <ReportView />;
}

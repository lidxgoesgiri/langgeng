import type { Metadata } from "next";
import { Suspense } from "react";

import { LabView } from "@/components/lab/lab-view";

export const metadata: Metadata = {
  title: "Lab",
  description: "Cohort heatmap, Kaplan–Meier curves, forecast fan chart and what-if simulator.",
};

export default function LabPage() {
  return (
    <Suspense>
      <LabView />
    </Suspense>
  );
}

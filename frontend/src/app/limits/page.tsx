import type { Metadata } from "next";

import { LimitsView } from "@/components/limits-view";

export const metadata: Metadata = {
  title: "Limits",
  description: "What the retention lab can and cannot tell you, and how its numbers were checked.",
};

export default function LimitsPage() {
  return <LimitsView />;
}

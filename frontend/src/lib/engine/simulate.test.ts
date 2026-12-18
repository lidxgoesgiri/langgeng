import { describe, expect, it } from "vitest";

import type { ScenarioParams, SimulationBasis } from "@/lib/api/types";

import cases from "./parity_cases.json";
import { simulate } from "./simulate";

type Case = { name: string; basis: SimulationBasis; params: ScenarioParams; expected: ReturnType<typeof simulate> };

describe("browser simulator matches the Python engine", () => {
  for (const c of cases as unknown as Case[]) {
    it(`parity: ${c.name}`, () => {
      const result = simulate(c.basis, c.params);
      // Identical operations in identical order: bit-for-bit equal, not just close.
      expect(result.months).toEqual(c.expected.months);
      expect(result.summary).toEqual(c.expected.summary);
    });
  }

  it("a zero change leaves the scenario on the baseline", () => {
    const c = (cases as unknown as Case[])[0];
    const r = simulate(c.basis, { ...c.params, churn_change_pct: 0, price_change_pct: 0, cost_per_customer: 0 });
    expect(r.months.every((m) => m.customers_saved === 0 && m.delta_mrr === 0)).toBe(true);
    expect(r.summary.break_even_month).toBeNull();
  });
});

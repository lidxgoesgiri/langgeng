import { describe, expect, it } from "vitest";

import type { ScenarioParams, SimulationBasis } from "@/lib/api/types";

import cases from "./parity_cases.json";
import { bestOffer, costScale, simulate } from "./simulate";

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

describe("intervention cost slider", () => {
  const basis = (arpu: number) => ({ ...(cases as unknown as Case[])[0].basis, groups: [{ age: 1, count: 10, value: arpu * 10 }] });

  it("keeps the Rupiah demos on round steps near 3% of what a customer pays", () => {
    expect(costScale(basis(121_811))).toEqual({ step: 500, max: 61_000, suggested: 3_500 });
  });

  it("scales down to a $29 plan without float noise", () => {
    expect(costScale(basis(29))).toEqual({ step: 0.1, max: 14.5, suggested: 0.9 });
  });
});

describe("fixed-duration budget choices", () => {
  const basis = (cases as unknown as Case[]).find(c => c.name === "komunitas")!.basis;
  const params = { duration_months: 6, horizon_months: 12, churn_change_pct: -20, cost_per_customer: 2800, price_change_pct: 0 };
  const offers = [null, 2].map(target => ({ target, summary: simulate(basis, { ...params, target_age: target }).summary }));
  it("maximizes contribution, even when the cheaper offer has better ROI", () => {
    expect(bestOffer(offers, 0)).toBeNull();
    expect(bestOffer(offers, 1_000_000)?.target).toEqual(2);
    expect(offers[1].summary.roi!).toBeGreaterThan(offers[0].summary.roi!);
    expect(bestOffer(offers, 10_000_000)).toEqual(offers[0]);
  });
  it("compares unrounded cost, includes equality and breaks ties by lower cost", () => {
    const limit = offers[1].summary.total_cost;
    expect(bestOffer(offers, limit - 0.001)).toBeNull();
    expect(bestOffer(offers, limit)).toBe(offers[1]);
    const tied = { target: null, summary: { ...offers[1].summary, total_cost: limit + 1 } };
    expect(bestOffer([tied, offers[1]], limit + 1)).toBe(offers[1]);
  });
  it("never credits a program with the price increase", () => {
    const summary = simulate(basis, { ...params, target_age: 2, price_change_pct: 5, churn_change_pct: 0 }).summary;
    expect(summary.combined_net).toBeGreaterThan(0);
    expect(summary.roi).toBe(-1);
    expect(summary.break_even_month).toBeNull();
    expect(bestOffer([{ target: 2, summary }], 1_000_000)).toBeNull();
  });
  it("respects margin and can recommend a free program", () => {
    const zero = simulate(basis, { ...params, margin_pct: 0 }).summary;
    expect(bestOffer([{ target: null, summary: zero }], 1e8)).toBeNull();
    const free = simulate(basis, { ...params, cost_per_customer: 0 }).summary;
    expect(bestOffer([{ target: null, summary: free }], 0)?.summary.roi).toBeNull();
  });
});

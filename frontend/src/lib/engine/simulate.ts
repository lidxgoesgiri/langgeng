// Browser copy of backend/app/forecast/engine.py `project` and backend/app/simulate/engine.py
// `simulate`, so the slider answers on every pointer move. Same operations in the same order:
// simulate.test.ts replays the backend's parity cases and expects identical numbers.
import type { ScenarioParams, SimulationBasis } from "@/lib/api/types";

export type ProjectRow = { month: number; start_active: number; start_targeted: number; active: number; churned: number; mrr: number };

/** With `targetAge`, the multiplier only reaches customers entering that month of life. */
export function project(basis: SimulationBasis, horizon: number, multiplier: number[], priceFactor: number, targetAge: number | null = null): ProjectRow[] {
  const hazard = basis.hazard;
  const tail = basis.tail_hazard;
  const cohorts: [number, number, number][] = [];
  for (const g of basis.groups) {
    const perCustomer = g.count > 0 ? g.value / g.count : 0.0;
    cohorts.push([g.age, g.count, perCustomer]);
  }
  const rows: ProjectRow[] = [];
  for (let m = 1; m <= horizon; m++) {
    const mult = multiplier[m - 1];
    let startActive = 0.0;
    for (const c of cohorts) startActive += c[1];
    let churned = 0.0;
    let startTargeted = 0.0;
    for (const c of cohorts) {
      const age = c[0] + 1;
      let h = age < hazard.length ? hazard[age] : tail;
      if (targetAge === null || age === targetAge) {
        h = h * mult;
        startTargeted += c[1];
      }
      if (h > 1.0) h = 1.0;
      const lost = c[1] * h;
      c[1] = c[1] - lost;
      c[0] = age;
      churned += lost;
    }
    cohorts.push([0, basis.new_per_month, basis.avg_value_new]);
    let active = 0.0;
    let mrr = 0.0;
    for (const c of cohorts) {
      active += c[1];
      mrr += c[1] * c[2] * priceFactor;
    }
    rows.push({ month: m, start_active: startActive, start_targeted: startTargeted, active, churned, mrr });
  }
  return rows;
}

export type SimMonth = {
  month: number;
  active_baseline: number;
  active_scenario: number;
  customers_saved: number;
  mrr_baseline: number;
  mrr_scenario: number;
  delta_mrr: number;
  cost: number;
  cumulative_delta_mrr: number;
  cumulative_cost: number;
  net_cumulative: number;
  roi_cumulative: number | null;
};

export type SimResult = {
  months: SimMonth[];
  summary: {
    customers_saved_end: number;
    total_delta_mrr: number;
    total_cost: number;
    net_gain: number;
    roi: number | null;
    break_even_month: number | null;
  };
};

export function simulate(basis: SimulationBasis, p: ScenarioParams): SimResult {
  const factor = 1.0 + p.churn_change_pct / 100.0;
  const price = 1.0 + p.price_change_pct / 100.0;
  const multiplier: number[] = [];
  for (let m = 1; m <= p.horizon_months; m++) multiplier.push(m <= p.duration_months ? factor : 1.0);
  const base = project(basis, p.horizon_months, new Array(p.horizon_months).fill(1.0), 1.0);
  const scen = project(basis, p.horizon_months, multiplier, price, p.target_age ?? null);
  const months: SimMonth[] = [];
  let cumDelta = 0.0;
  let cumCost = 0.0;
  let breakEven: number | null = null;
  for (let i = 0; i < base.length; i++) {
    const b = base[i];
    const s = scen[i];
    const m = b.month;
    const cost = m <= p.duration_months ? p.cost_per_customer * s.start_targeted : 0.0;
    const delta = s.mrr - b.mrr;
    cumDelta += delta;
    cumCost += cost;
    const net = cumDelta - cumCost;
    const roi = cumCost > 0 ? net / cumCost : null;
    if (breakEven === null && cumCost > 0 && net >= 0) breakEven = m;
    months.push({
      month: m,
      active_baseline: b.active,
      active_scenario: s.active,
      customers_saved: s.active - b.active,
      mrr_baseline: b.mrr,
      mrr_scenario: s.mrr,
      delta_mrr: delta,
      cost,
      cumulative_delta_mrr: cumDelta,
      cumulative_cost: cumCost,
      net_cumulative: net,
      roi_cumulative: roi,
    });
  }
  const last = months[months.length - 1];
  return {
    months,
    summary: {
      customers_saved_end: last.customers_saved,
      total_delta_mrr: last.cumulative_delta_mrr,
      total_cost: last.cumulative_cost,
      net_gain: last.net_cumulative,
      roi: last.roi_cumulative,
      break_even_month: breakEven,
    },
  };
}

/** Intervention-cost slider from what an active customer pays per month (ARPU): up to half of it
 *  in round 1-2-5 steps near ARPU/200, starting at about 3% of it. The same slider then fits a
 *  Rp 120,000 coffee plan and a $29 SaaS plan. */
export function costScale(basis: SimulationBasis) {
  const count = basis.groups.reduce((a, g) => a + g.count, 0);
  const arpu = count ? basis.groups.reduce((a, g) => a + g.value, 0) / count : basis.avg_value_new;
  const raw = Math.max(arpu, 0.01) / 200;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = [5, 2, 1].map((m) => m * unit).find((s) => s <= raw) ?? unit;
  const on = (x: number) => Number((x * step).toPrecision(12));
  return { step, max: on(Math.ceil((arpu * 0.5) / step)), suggested: on(Math.max(1, Math.round((arpu * 0.03) / step))) };
}

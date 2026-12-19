"""Markdown report built only from engine output, signed so edits can be detected."""

from math import ceil

from app.audit.backtest import METHOD as BACKTEST_METHOD
from app.platform.config import ENGINE_VERSION
from app.platform.explain import _money, _num, _pct, month_label
from app.platform.signing import sign_text, verify_text
from app.survival.service import METHOD as SURVIVAL_METHOD

SEPARATOR = "\n---\n"
SIGNATURE_LABEL = "Signature"

L = {
    "id": {
        "title": "Laporan Retensi Langgeng",
        "dataset": "Dataset",
        "synthetic": "data sintetis",
        "uploaded": "CSV unggahan pengguna",
        "date": "Tanggal analisis",
        "rows": "Baris dipakai",
        "skipped": "dilewati",
        "filter": "Filter segmen",
        "engine": "Mesin",
        "finding": "Temuan utama",
        "compared": "Paket dan segmen dibandingkan (uji log-rank)",
        "by": {"plan": "Paket", "segment": "Segmen"},
        "oe": "churn teramati/diharapkan",
        "kpi": "Ringkasan KPI",
        "metric": "Metrik",
        "value": "Nilai",
        "compare": "Pembanding",
        "active": "Pelanggan aktif",
        "month_ago": "sebulan lalu",
        "churn": "Churn bulanan",
        "median": "Median lifetime",
        "months": "bulan",
        "not_reached": "belum tercapai",
        "mrr": "MRR",
        "at_risk": "MRR berisiko bulan depan",
        "lost_last": "hilang bulan lalu",
        "cohorts": "Retensi per cohort",
        "cohort": "Cohort",
        "customers": "Pelanggan",
        "survive": "Bertahan bln",
        "forecast": "Forecast (interval prediksi)",
        "month": "Bulan",
        "expected": "Ekspektasi aktif",
        "no_forecast": "Forecast tidak dibuat",
        "scenario": "Skenario what-if",
        "params": "Parameter",
        "churn_change": "perubahan churn",
        "price_change": "perubahan harga",
        "cost": "biaya per pelanggan per bulan",
        "target": "perubahan churn dan biaya hanya pada bulan langganan ke-{m}",
        "duration": "durasi",
        "saved": "Pelanggan terselamatkan",
        "delta_mrr": "Selisih MRR",
        "delta_total": "Tambahan pendapatan",
        "program_cost": "Total biaya program",
        "net": "Kontribusi program setelah biaya",
        "margin": "margin kontribusi",
        "price_revenue": "Dampak harga pada pendapatan",
        "program_revenue": "Tambahan pendapatan program pada harga yang sama",
        "combined": "Kontribusi gabungan setelah biaya",
        "trend_wins": "Tren tiga bulan lebih akurat pada pengujian ini.",
        "scope": "Dampak penawaran adalah asumsi. Perubahan harga berlaku untuk semua pelanggan sepanjang proyeksi. ROI program dan impas membandingkan dua skenario pada harga yang sama. Kalikan tambahan pendapatan program dengan margin kontribusi lalu kurangi biaya program. Perhitungan ini mengecualikan biaya operasional lain.",
        "excluded": "Bulan langganan ke-{age}: churn kelompok {cohort} mencapai {observed}. Simulasi memakai {base}% karena lonjakan ini diasumsikan tidak berulang.",
        "shared": "Lonjakan pada bulan langganan ke-{age} terlihat pada data gabungan. Simulasi tetap memakai tingkat dasar {base}%.",
        "comparison": "MAPE pembanding pada titik yang sama: nilai terakhir {last}, tren tiga bulan {trend}.",
        "horizon": "Uji 1–3 bulan mencakup {months} bulan kalender unik. Jendela uji dapat tumpang tindih. Uji ini tidak memvalidasi bulan berikutnya atau ROI.",
        "no_mape": "MAPE tidak tersedia karena semua nilai aktual nol.",
        "roi": "ROI program",
        "break_even": "Bulan impas",
        "never": "tidak tercapai dalam horizon",
        "no_cost": "tanpa biaya",
        "backtest": "Backtest forecast",
        "points": "titik uji",
        "coverage": "cakupan interval 80%",
        "coverage95": "cakupan interval 95%",
        "verdict": {"good": "baik", "fair": "cukup", "poor": "buruk"},
        "calibration": {
            "calibrated": "terkalibrasi",
            "overconfident": "terlalu yakin (interval terlalu sempit)",
            "conservative": "konservatif (interval lebar)",
        },
        "no_backtest": "Backtest tidak dapat dijalankan",
        "warnings": "Peringatan",
        "method": "Metode",
        "assumptions": "Asumsi skenario",
        "verify": "Verifikasi: kirim isi file ini ke POST /v1/report/verify.",
    },
    "en": {
        "title": "Langgeng Retention Report",
        "dataset": "Dataset",
        "synthetic": "synthetic data",
        "uploaded": "user-uploaded CSV",
        "date": "Analysis date",
        "rows": "Rows used",
        "skipped": "skipped",
        "filter": "Segment filter",
        "engine": "Engine",
        "finding": "Key finding",
        "compared": "Plans and segments compared (log-rank test)",
        "by": {"plan": "Plan", "segment": "Segment"},
        "oe": "observed/expected churn",
        "kpi": "KPI summary",
        "metric": "Metric",
        "value": "Value",
        "compare": "Comparison",
        "active": "Active customers",
        "month_ago": "a month ago",
        "churn": "Monthly churn",
        "median": "Median lifetime",
        "months": "months",
        "not_reached": "not reached yet",
        "mrr": "MRR",
        "at_risk": "MRR at risk next month",
        "lost_last": "lost last month",
        "cohorts": "Retention by cohort",
        "cohort": "Cohort",
        "customers": "Customers",
        "survive": "Surviving mo.",
        "forecast": "Forecast (prediction intervals)",
        "month": "Month",
        "expected": "Expected active",
        "no_forecast": "No forecast produced",
        "scenario": "What-if scenario",
        "params": "Parameters",
        "churn_change": "churn change",
        "price_change": "price change",
        "cost": "cost per customer per month",
        "target": "churn change and cost only in subscription month {m}",
        "duration": "duration",
        "saved": "Customers saved",
        "delta_mrr": "MRR difference",
        "delta_total": "Added revenue",
        "program_cost": "Total program cost",
        "net": "Program contribution after costs",
        "margin": "contribution margin",
        "price_revenue": "Price effect on revenue",
        "program_revenue": "Added program revenue at the same price",
        "combined": "Combined contribution after costs",
        "trend_wins": "The three-month trend was more accurate in this test.",
        "scope": "The offer effect is assumed. Price changes apply to all customers throughout the forecast. Program ROI and break-even compare offers at the same price. Multiply added program revenue by the contribution margin and subtract program costs. Other operating expenses are excluded.",
        "excluded": "In subscription month {age}, the {cohort} cohort lost {observed}. The simulation uses {base}% because it assumes this spike will not recur.",
        "shared": "The spike in subscription month {age} appears in the pooled data. The simulation retains a baseline rate of {base}%.",
        "comparison": "Baseline MAPE on the same points: last count {last}, three-month trend {trend}.",
        "horizon": "The 1–3 month test spans {months} distinct calendar months. Test windows can overlap. This does not validate later months or ROI.",
        "no_mape": "MAPE is unavailable because all actual counts are zero.",
        "roi": "Program ROI",
        "break_even": "Break-even month",
        "never": "not reached within the horizon",
        "no_cost": "no cost",
        "backtest": "Forecast backtest",
        "points": "test points",
        "coverage": "80% interval coverage",
        "coverage95": "95% interval coverage",
        "verdict": {"good": "good", "fair": "fair", "poor": "poor"},
        "calibration": {
            "calibrated": "calibrated",
            "overconfident": "overconfident (intervals too narrow)",
            "conservative": "conservative (wide intervals)",
        },
        "no_backtest": "Backtest could not run",
        "warnings": "Warnings",
        "method": "Method",
        "assumptions": "Scenario assumptions",
        "verify": "Verify: send this file's content to POST /v1/report/verify.",
    },
}


def _survival_at(curve: list[dict], month: int) -> str | None:
    return next((p["survival"] for p in curve if p["month"] == month), None)


def _plan_lines(scenario, locale, currency):
    p, result = scenario["params"], scenario["allocation"]
    idn = locale == "id"
    t = L[locale]
    budget = p["budget"]
    winner = result["recommended"]
    maximum = p["max_duration_months"]
    scale = 1 if currency == "IDR" else 100

    def cash(value):
        return _money(value, locale, currency, exact=True)

    def cost(value):
        return cash(ceil(value * scale) / scale)

    def audience(age):
        if age is None:
            return "Semua pelanggan" if idn else "Every customer"
        return f"Bulan ke-{age}" if idn else f"Month {age} only"

    def describe(offer):
        if not offer:
            return "Tanpa program" if idn else "No program"
        return f"{audience(offer['target_age'])} · {offer['duration_months']} {t['months']}"

    def thresholds(info):
        value = info["min_reduction_pct"]
        minimum = "–" if value is None else f"{value}%"
        threshold = (
            "Penurunan churn relatif minimum untuk impas"
            if idn
            else "Minimum relative churn reduction to break even"
        )
        stress = "Biaya jika pendaftar naik 10%" if idn else "Cost if new arrivals rise 10%"
        warning = (
            (" · melebihi anggaran" if idn else " · over budget")
            if info["stress_cost"] > budget
            else ""
        )
        return [
            f"- {threshold} · {minimum} (0–60%, " + ("langkah 1%" if idn else "1% steps") + ")",
            f"- {stress} · {cost(info['stress_cost'])}{warning}",
        ]

    label = "Pilihan dengan kontribusi terbesar" if idn else "Highest contribution within budget"
    heading = "Anggaran program" if idn else "Program budget"
    comparison = "Durasi yang diuji" if idn else "Durations evaluated"
    duration = f"1–{maximum}" if maximum else str(p["duration_months"])
    summary = winner["summary"] if winner else None
    roi = _pct(summary["roi"], locale) if summary and summary["roi"] is not None else "–"
    alt = result["lower_budget"]
    lines = [
        f"### {heading} · {cash(budget)}",
        "",
        f"**{label} · {describe(winner)}**",
        "",
        f"- {comparison} · {duration} {t['months']}",
        f"- {t['program_cost']} · {cost(summary['total_cost'] if summary else 0)}",
        f"- {t['net']} · {cash(summary['net_gain'] if summary else 0)}",
        f"- {t['roi']} · {roi}",
    ]
    if winner:
        lines += thresholds(winner)
    else:
        lines.append(
            "- "
            + (
                "Tidak ada pilihan dalam anggaran dengan kontribusi positif."
                if idn
                else "No affordable option has positive contribution."
            )
        )
    lines += [
        f"- {heading} −20% · {cash(budget * 0.8)} · {describe(alt)}",
        "",
        (
            "Biaya adalah estimasi yang dibulatkan ke atas. Skenario aktif di bawah bisa berbeda dari rekomendasi."
            if idn
            else "Estimated costs are rounded up for display. The active scenario below can differ from this recommendation."
        ),
        "",
        "### "
        + ("Skenario aktif" if idn else "Active scenario")
        + f" · {audience(p['target_age'])} · {p['duration_months']} {t['months']}",
        "",
    ]
    if scenario["summary"]["total_cost"] > budget:
        lines += [
            "**"
            + (
                "Biaya skenario aktif melebihi anggaran."
                if idn
                else "Active scenario exceeds the budget."
            )
            + "**",
            "",
        ]
    for name, option in result["options"].items():
        target = result["target_age"] if name == "target" else None
        lines.append(
            f"- {audience(target)} · {t['program_cost']} {cost(option['total_cost'])} · {t['net']} {_money(option['net_gain'], locale, currency)}"
        )
    return lines + thresholds(result["selected"]) + [""]


def build_report(
    meta: dict,
    survival: dict,
    explanation: dict,
    forecast: dict | None,
    forecast_error: str | None,
    backtest: dict | None,
    backtest_error: str | None,
    scenario: dict | None,
    locale: str,
) -> str:
    t = L[locale]
    ds = survival["dataset"]
    k = survival["kpis"]
    cur = ds.get("currency")
    lines = [f"# {t['title']} — {meta['name']}", ""]
    origin = t["synthetic"] if ds["synthetic"] else t["uploaded"]
    lines += [
        f"- {t['dataset']}: {meta['name']} ({origin})",
        f"- {t['date']}: {survival['analysis_date']}",
        f"- {t['rows']}: {_num(ds['rows_valid'], locale)} ({_num(ds['rows_invalid'], locale)} {t['skipped']})",
    ]
    if ds["segment_filter"]:
        lines.append(f"- {t['filter']}: {', '.join(ds['segment_filter'])}")
    lines += [f"- {t['engine']}: {ENGINE_VERSION}", ""]

    lines += [
        f"## {t['finding']}",
        "",
        f"**{explanation['headline']}**",
        "",
        explanation["summary"],
        "",
    ]
    lines += [f"- {b}" for b in explanation["bullets"]] + [""]

    tests = [r for r in (survival.get("log_rank") or {}).values() if r]
    if tests:
        lines += [f"## {t['compared']}", ""]
        for r in tests:
            groups = ", ".join(
                f"{g['name']} {_num(g['observed'], locale)}/{_num(g['expected'], locale)}"
                for g in r["groups"]
            )
            lines.append(
                f"- {t['by'][r['by']]}: χ² = {_num(r['chi2'], locale, 1)}, df = {r['df']}, "
                f"p = {r['p_value']:.2g} · {groups} ({t['oe']})"
            )
            if r["left_out"]:
                label = "Dikecualikan" if locale == "id" else "Excluded"
                lines.append(f"  - {label} (n < 30 / top 8): {', '.join(r['left_out'])}")
        threshold = 0.05 / len(tests)
        note = (
            "Waktu bergabung bisa memengaruhi hasil. Ambang Bonferroni"
            if locale == "id"
            else "Join dates may confound the comparison. Bonferroni threshold"
        )
        lines += ["", f"{note} = {threshold:g}", ""]

    median = (
        f"{k['median_lifetime_months']} {t['months']}"
        if k["median_lifetime_months"] is not None
        else t["not_reached"]
    )
    lines += [
        f"## {t['kpi']}",
        "",
        f"| {t['metric']} | {t['value']} | {t['compare']} |",
        "|---|---:|---:|",
        f"| {t['active']} | {_num(k['active_customers'], locale)} | {_num(k['active_customers_prev'], locale)} ({t['month_ago']}) |",
        f"| {t['churn']} ({month_label(k['period'], locale)}) | {_pct(k['monthly_churn_rate'], locale)} | {_pct(k['monthly_churn_rate_prev'], locale)} ({month_label(k['prev_period'], locale)}) |",
        f"| {t['median']} | {median} | — |",
        f"| {t['mrr']} | {_money(k['mrr'], locale, cur)} | — |",
        f"| {t['at_risk']} | {_money(k['mrr_at_risk'], locale, cur)} | {_money(k['mrr_lost_last_month'], locale, cur)} ({t['lost_last']}) |",
        "",
    ]

    lines += [
        f"## {t['cohorts']}",
        "",
        f"| {t['cohort']} | {t['customers']} | {t['survive']} 3 | {t['survive']} 6 | {t['survive']} 12 | {t['median']} |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for c in survival["cohorts"]:
        cells = [_survival_at(c["curve"], m) for m in (3, 6, 12)]
        lines.append(
            f"| {month_label(c['cohort'], locale)} | {_num(c['customers'], locale)} | "
            + " | ".join(_pct(v, locale) if v is not None else "—" for v in cells)
            + f" | {c['median_lifetime_months'] if c['median_lifetime_months'] is not None else '—'} |"
        )
    lines.append("")

    lines += [f"## {t['forecast']}", ""]
    if forecast:
        if forecast["assumptions"].get("active_calibration"):
            lines += [
                (
                    "Interval 80% dan 95% pelanggan aktif disesuaikan per bulan proyeksi memakai data sintetis terpisah."
                    if locale == "id"
                    else "Active customer intervals at 80% and 95% are calibrated by horizon on separate synthetic data."
                ),
                "",
            ]
        lines += [
            f"| {t['month']} | {t['expected']} | 80% | 95% | {t['mrr']} |",
            "|---|---:|---:|---:|---:|",
        ]
        for p in forecast["forecast"]:
            a = p["active"]
            lines.append(
                f"| {month_label(p['month'], locale)} | {_num(a['expected'], locale)} | "
                f"{_num(a['p10'], locale)}–{_num(a['p90'], locale)} | {_num(a['p2_5'], locale)}–{_num(a['p97_5'], locale)} | "
                f"{_money(p['mrr']['expected'], locale, cur)} |"
            )
        lines.append("")
    else:
        lines += [f"{t['no_forecast']}: {forecast_error}", ""]

    if scenario:
        p = scenario["params"]
        s = scenario["summary"]
        be = s["break_even_month"]
        break_even = (
            str(be) if be is not None else (t["no_cost"] if s["total_cost"] == 0 else t["never"])
        )
        lines += [f"## {t['scenario']}", "", t["scope"], ""]
        if scenario.get("allocation"):
            lines += _plan_lines(scenario, locale, cur)
        finding = survival["finding"]
        age = finding["month"]
        if forecast and age:
            basis = forecast["simulation_basis"]
            rates = basis["hazard"]
            base = rates[age] if age < len(rates) else basis["tail_hazard"]
            excluded = forecast["assumptions"]["excluded_cohort_cells"]
            if {"cohort": finding["cohort"], "month": age} in excluded:
                lines += [
                    t["excluded"].format(
                        age=age,
                        cohort=month_label(finding["cohort"], locale),
                        observed=_pct(finding["hazard"], locale),
                        base=_num(base * 100, locale, 2),
                    ),
                    "",
                ]
            elif finding["type"] == "age_spike":
                lines += [t["shared"].format(age=age, base=_num(base * 100, locale, 2)), ""]
        lines += [
            f"{t['params']}: {t['churn_change']} {_num(p['churn_change_pct'], locale, 0)}%, "
            f"{t['price_change']} {_num(p['price_change_pct'], locale, 0)}%, "
            f"{t['margin']} {_num(p['margin_pct'], locale, 2)}%, "
            f"{t['cost']} {_money(p['cost_per_customer'], locale, cur, exact=True)}, "
            f"{t['duration']} {p['duration_months']} {t['months']}"
            + (f", {t['target'].format(m=p['target_age'])}." if p.get("target_age") else "."),
            "",
            f"| {t['month']} | {t['saved']} | {t['delta_mrr']} | {t['net']} | {t['roi']} |",
            "|---|---:|---:|---:|---:|",
        ]
        for row in scenario["months"]:
            roi = _pct(row["roi_cumulative"], locale) if row["roi_cumulative"] is not None else "—"
            lines.append(
                f"| {month_label(row['label'], locale)} | {_num(row['customers_saved'], locale, 1)} | "
                f"{_money(row['delta_mrr'], locale, cur)} | {_money(row['net_cumulative'], locale, cur)} | {roi} |"
            )
        lines += [
            "",
            f"- {t['delta_total']}: {_money(s['total_delta_mrr'], locale, cur)}",
            f"- {t['price_revenue']}: {_money(s['price_revenue'], locale, cur)}",
            f"- {t['program_revenue']}: {_money(s['program_revenue'], locale, cur)}",
            f"- {t['combined']}: {_money(s['combined_net'], locale, cur)}",
            f"- {t['program_cost']}: {_money(s['total_cost'], locale, cur)}",
            f"- {t['net']}: {_money(s['net_gain'], locale, cur)}",
            f"- {t['break_even']}: {break_even}",
            "",
        ]

    lines += [f"## {t['backtest']}", ""]
    if backtest:
        benchmark = backtest["benchmark"]
        if benchmark["scored_points"]:
            lines += [
                f"- MAPE: {_pct(backtest['mape'], locale)} ({t['verdict'][backtest['verdict']]}), "
                f"{benchmark['scored_points']} {t['points']}",
                "- "
                + t["comparison"].format(
                    last=_pct(benchmark["last_mape"], locale),
                    trend=_pct(benchmark["trend_mape"], locale),
                ),
            ]
            if benchmark["trend_mape"] < backtest["mape"]:
                lines.append("- " + t["trend_wins"])
        else:
            lines.append("- " + t["no_mape"])
        lines += [
            "- " + t["horizon"].format(months=benchmark["unique_months"]),
            f"- {t['coverage']}: {_pct(backtest['coverage_80'], locale)} ({t['calibration'][backtest['calibration']]})",
            f"- {t['coverage95']}: {_pct(backtest['coverage_95'], locale)}",
            "",
        ]
    else:
        lines += [f"{t['no_backtest']}: {backtest_error}", ""]

    warnings = [w["message"] for w in survival["warnings"]]
    if forecast:
        warnings += forecast["warnings"]
    if backtest:
        warnings += backtest["warnings"]
    if warnings:
        lines += [f"## {t['warnings']}", ""] + [f"- {w}" for w in warnings] + [""]

    lines += [
        f"## {t['method']}",
        "",
        f"- {SURVIVAL_METHOD}",
        f"- {survival['finding']['test']}.",
    ]
    if forecast:
        lines.append(f"- {forecast['method']}")
    lines.append(f"- {BACKTEST_METHOD.format(draws=200, h=3)}")
    if scenario:
        lines += ["", f"### {t['assumptions']}", ""] + [f"- {a}" for a in scenario["assumptions"]]
    lines += ["", f"_{t['verify']}_"]
    body = "\n".join(lines).rstrip() + "\n"
    return body + SEPARATOR + f"{SIGNATURE_LABEL}: {sign_text(body)}\n"


def verify_report(text: str) -> bool:
    text = text.replace("\r\n", "\n")
    idx = text.rfind(SEPARATOR)
    if idx < 0:
        return False
    body, tail = text[:idx], text[idx + len(SEPARATOR) :].strip()
    if not tail.startswith(f"{SIGNATURE_LABEL}: "):
        return False
    return verify_text(body, tail.split(": ", 1)[1].strip())

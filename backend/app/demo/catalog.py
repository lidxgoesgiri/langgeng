"""The three synthetic demo datasets. All data here is generated, never real customers."""

from datetime import date
from functools import cache
from pathlib import Path

from app.demo.generator import Plan, Segment, Spec, Spike

DATA_DIR = Path(__file__).parent / "data"
ANALYSIS_DATE = date(2026, 12, 1)
GENERATOR_VERSION = "1"

SPECS: dict[str, Spec] = {
    "umkm": Spec(
        seed=20261201,
        analysis_date=ANALYSIS_DATE,
        first_cohort=date(2025, 6, 1),
        cohorts=18,
        base_size=88,
        growth=1.012,
        hazard=(0.085, 0.06, 0.052, 0.047, 0.043, 0.04, 0.038, 0.036, 0.035, 0.034, 0.033, 0.032),
        plans=(
            Plan("Reguler", 0.72, (89000, 99000, 119000)),
            Plan("Premium", 0.28, (159000, 189000), 0.8),
        ),
        segments=(
            Segment("Instagram", 0.45, 1.1),
            Segment("WhatsApp", 0.35, 0.85),
            Segment("Marketplace", 0.20, 1.15),
        ),
        id_prefix="KP",
        size_overrides={"2026-03": 1.55},
        plan_overrides={
            "2026-03": (
                Plan("Promo 3 bulan", 0.78, (59000,)),
                Plan("Reguler", 0.16, (89000, 99000, 119000)),
                Plan("Premium", 0.06, (159000, 189000), 0.8),
            )
        },
        spikes=(Spike(age=3, extra=0.40, cohort="2026-03", plan="Promo 3 bulan"),),
    ),
    "komunitas": Spec(
        seed=20261202,
        analysis_date=ANALYSIS_DATE,
        first_cohort=date(2025, 9, 1),
        cohorts=15,
        base_size=72,
        growth=1.0,
        hazard=(0.09, 0.09, 0.075, 0.06, 0.055, 0.05, 0.048, 0.046),
        plans=(
            Plan("Bulanan", 0.8, (75000,)),
            Plan("Plus Mentor", 0.2, (150000,), 0.7),
        ),
        segments=(
            Segment("Pelajar", 0.5, 1.1),
            Segment("Mahasiswa", 0.3, 1.0),
            Segment("Pekerja", 0.2, 0.8),
        ),
        id_prefix="KK",
        size_overrides={"2026-07": 1.35, "2026-11": 0.25},
        spikes=(Spike(age=2, extra=0.19),),
    ),
    "saas": Spec(
        seed=20261203,
        analysis_date=ANALYSIS_DATE,
        first_cohort=date(2025, 1, 1),
        cohorts=23,
        base_size=46,
        growth=1.025,
        hazard=(0.06, 0.042, 0.036, 0.032, 0.03, 0.028, 0.026, 0.025, 0.024, 0.023, 0.022),
        plans=(
            Plan("Basic", 0.65, (99000,)),
            Plan("Pro", 0.35, (249000,), 0.7),
        ),
        segments=(
            Segment("Retail", 0.5, 1.0),
            Segment("F&B", 0.35, 1.1),
            Segment("Jasa", 0.15, 0.9),
        ),
        id_prefix="KS",
    ),
}

META: dict[str, dict] = {
    "umkm": {
        "name": {"id": "Kopi Pagi", "en": "Kopi Pagi"},
        "kind": {"id": "UMKM langganan", "en": "Small-business subscription"},
        "description": {
            "id": "Langganan biji kopi bulanan dari roastery kecil. Kampanye promo Maret 2026 mendatangkan banyak pelanggan baru dengan harga perkenalan 3 bulan.",
            "en": "Monthly coffee-bean subscription from a small roastery. A March 2026 promo brought many new customers on a 3-month introductory price.",
        },
    },
    "komunitas": {
        "name": {"id": "Kelas Kode Akhir Pekan", "en": "Weekend Code Club"},
        "kind": {"id": "Komunitas belajar", "en": "Learning community"},
        "description": {
            "id": "Keanggotaan bulanan komunitas belajar coding. Kelas dasar selesai di bulan pertama, lalu anggota memilih lanjut atau berhenti.",
            "en": "Monthly membership of a coding community. The beginner track ends after the first month, then members decide to stay or leave.",
        },
    },
    "saas": {
        "name": {"id": "KasirKu", "en": "KasirKu"},
        "kind": {"id": "SaaS kecil", "en": "Small SaaS"},
        "description": {
            "id": "Aplikasi kasir untuk toko kecil, paket Basic dan Pro. Retensi sehat dan stabil.",
            "en": "Point-of-sale app for small shops with Basic and Pro plans. Healthy, steady retention.",
        },
    },
}


def dataset_ids() -> list[str]:
    return list(SPECS)


@cache
def load_csv(dataset_id: str) -> str:
    return (DATA_DIR / f"{dataset_id}.csv").read_text(encoding="utf-8")


def describe(dataset_id: str) -> dict:
    text = load_csv(dataset_id)
    return {
        "id": dataset_id,
        **META[dataset_id],
        "synthetic": True,
        "currency": "IDR",
        "analysis_date": ANALYSIS_DATE.isoformat(),
        "rows": text.count("\n") - 1,
        "generator_version": GENERATOR_VERSION,
    }

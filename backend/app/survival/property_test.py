from hypothesis import given, settings
from hypothesis import strategies as st

from app.survival.engine import Spell, kaplan_meier

spells = st.lists(
    st.builds(Spell, st.integers(min_value=0, max_value=24), st.booleans()),
    min_size=1,
    max_size=300,
).map(lambda xs: [Spell(max(s.duration, 1), True) if s.event else s for s in xs])


@settings(max_examples=200, deadline=None)
@given(spells)
def test_survival_never_rises_and_stays_in_unit_interval(xs):
    curve = kaplan_meier(xs)
    previous = 1.0
    for p in curve:
        assert 0.0 <= p.survival <= previous + 1e-12
        assert 0.0 <= p.ci_low <= p.survival + 1e-12
        assert p.survival - 1e-12 <= p.ci_high <= 1.0
        assert 0 <= p.churned <= p.at_risk
        previous = p.survival


@settings(max_examples=200, deadline=None)
@given(spells)
def test_every_customer_is_accounted_for_once(xs):
    curve = kaplan_meier(xs)
    assert curve[0].at_risk == len(xs)
    assert sum(p.churned + p.censored for p in curve) == len(xs)

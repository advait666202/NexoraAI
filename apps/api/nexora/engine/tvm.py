"""Time value of money. Part C: Alex. Also used by POST /api/v1/plan/preview.

Placeholder: only the signatures from docs/Nexora_AI_Tech_Stack.md, section 6.1.
"""


def future_value(pv: float, monthly: float, annual_rate: float, years: int) -> float: ...


def real_value(nominal: float, inflation: float, years: float) -> float: ...


def required_monthly_saving(
    goal_real: float, pv: float, annual_rate: float, inflation: float, years: int
) -> float: ...

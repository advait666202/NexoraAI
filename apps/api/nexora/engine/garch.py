"""GARCH(1,1) volatility with Student-t errors, for the Monte Carlo simulation. Part C: Alex.

Fits a GARCH(1,1) model with Student-t errors (the ``arch`` package) to daily simple returns
and turns it into a volatility for each simulated month:

- For the first ``conditional_years`` (1 to 3, default 2) the month's volatility follows the
  model's own forecast, starting from today's conditional variance and decaying toward the
  long-run (unconditional) variance at the rate the model estimated:
  ``sigma2[h] = long_run + persistence ** (h - 1) * (sigma2[1] - long_run)`` per trading day,
  summed over the month's 21 trading days.
- After that, every month uses the long-run variance ``omega / (1 - alpha - beta)``.

The fit falls back to constant (historical) volatility, and says why, when there are fewer
than ``MIN_OBSERVATIONS`` returns, when the optimiser does not converge, when the parameters
are not finite or not stationary (``alpha + beta >= 1``), or when the fit raises. The fit
itself has no randomness; the simulations that use it are seeded (monte_carlo.py).

Conventions: returns are simple daily decimals (0.01 = +1%); volatilities are annualised
decimals over 252 trading days (21 a month). The model is fitted in percent units for
numerical stability and converted back.
"""

from __future__ import annotations

import math
import warnings
from collections.abc import Sequence
from dataclasses import dataclass, field

import numpy as np

MIN_OBSERVATIONS = 500
TRADING_DAYS_PER_YEAR = 252
TRADING_DAYS_PER_MONTH = 21
DEFAULT_CONDITIONAL_YEARS = 2
MAX_CONDITIONAL_YEARS = 3

MODEL_GARCH = "GARCH(1,1) with Student-t errors"
MODEL_CONSTANT = "Constant volatility (historical)"


@dataclass(frozen=True)
class VolatilityFit:
    """The volatility model for a simulation, with what was fitted or why it fell back.

    ``current_volatility`` is the model's forecast for the next trading day and
    ``long_run_volatility`` its unconditional level, both annualised. In the fallback both
    equal ``sample_volatility``. ``monthly_volatility`` covers the conditional window only;
    use ``schedule`` for a whole horizon.
    """

    model: str
    fallback: bool
    fallback_reason: str | None
    observations: int
    sample_volatility: float
    current_volatility: float
    long_run_volatility: float
    conditional_years: int
    persistence: float | None = None
    degrees_of_freedom: float | None = None
    params: dict[str, float] = field(default_factory=dict)
    monthly_volatility: tuple[float, ...] = ()

    def schedule(self, months: int) -> list[float]:
        """Annualised volatility for each of ``months`` simulated months."""
        if months < 1:
            raise ValueError(f"months must be 1 or more (got {months!r})")
        window = list(self.monthly_volatility[:months])
        return window + [self.long_run_volatility] * (months - len(window))


def sample_volatility(returns: Sequence[float]) -> float:
    """Historical volatility of daily returns, annualised (sample standard deviation)."""
    return _annualised_std(_as_returns(returns))


def _annualised_std(values: np.ndarray) -> float:
    if float(np.ptp(values)) == 0.0:  # every return equal (np.std can round to just above 0)
        return 0.0
    return float(np.std(values, ddof=1) * math.sqrt(TRADING_DAYS_PER_YEAR))


def _as_returns(returns: Sequence[float]) -> np.ndarray:
    values = np.asarray(returns, dtype=np.float64)
    if values.ndim != 1 or values.size < 2:
        raise ValueError("returns must be a flat sequence of at least 2 daily returns")
    if not np.all(np.isfinite(values)):
        raise ValueError("returns must all be finite numbers")
    if np.any(values <= -1):
        raise ValueError("a simple daily return cannot be -100% or lower")
    return values


def _constant(values: np.ndarray, years: int, reason: str) -> VolatilityFit:
    sigma = _annualised_std(values)
    return VolatilityFit(
        model=MODEL_CONSTANT,
        fallback=True,
        fallback_reason=reason,
        observations=int(values.size),
        sample_volatility=sigma,
        current_volatility=sigma,
        long_run_volatility=sigma,
        conditional_years=years,
    )


def fit_garch(
    returns: Sequence[float],
    *,
    min_observations: int = MIN_OBSERVATIONS,
    conditional_years: int = DEFAULT_CONDITIONAL_YEARS,
) -> VolatilityFit:
    """Fit GARCH(1,1) with Student-t errors to daily returns, or fall back with a reason.

    Args:
        returns: Simple daily returns as decimals, oldest first. At least 2.
        min_observations: Fewest returns the GARCH fit is tried on. Defaults to 500.
        conditional_years: Years (1 to 3) that follow the model's forecast before the
            long-run variance takes over.

    Returns:
        A VolatilityFit. ``fallback`` is True, with ``fallback_reason``, when constant
        historical volatility is used instead.

    Raises:
        ValueError: if the returns are not finite, fewer than 2, or ``conditional_years``
            is outside 1 to 3.
    """
    values = _as_returns(returns)
    if not 1 <= conditional_years <= MAX_CONDITIONAL_YEARS:
        raise ValueError(f"conditional_years must be 1 to 3 (got {conditional_years!r})")
    years = int(conditional_years)
    if values.size < min_observations:
        return _constant(
            values,
            years,
            f"Only {values.size} daily returns; GARCH needs at least {min_observations}.",
        )
    if _annualised_std(values) == 0.0:
        return _constant(values, years, "The returns do not vary, so GARCH cannot be fitted.")

    try:
        from arch import arch_model

        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            result = arch_model(
                values * 100.0,
                mean="Constant",
                vol="GARCH",
                p=1,
                q=1,
                dist="t",
                rescale=False,
            ).fit(disp="off", show_warning=False)
            next_variance = float(result.forecast(horizon=1, reindex=False).variance.values[-1, 0])
    except Exception as error:  # Any fitting failure falls back, with its type recorded.
        return _constant(values, years, f"GARCH fit failed ({type(error).__name__}).")

    if result.convergence_flag != 0:
        return _constant(values, years, "The GARCH optimiser did not converge.")
    params = {name: float(value) for name, value in result.params.items()}
    names = ("omega", "alpha[1]", "beta[1]", "nu")
    omega, alpha, beta, nu = (params.get(name, math.nan) for name in names)
    if not all(math.isfinite(x) for x in (omega, alpha, beta, nu, next_variance)):
        return _constant(values, years, "The GARCH fit returned parameters that are not finite.")
    persistence = alpha + beta
    if omega <= 0 or persistence >= 1:
        return _constant(
            values,
            years,
            f"The fitted GARCH is not stationary (alpha + beta = {persistence:.3f}).",
        )

    long_run = omega / (1.0 - persistence)  # daily variance, percent squared
    days = np.arange(years * TRADING_DAYS_PER_YEAR)
    daily = long_run + persistence**days * (next_variance - long_run)
    monthly = daily.reshape(-1, TRADING_DAYS_PER_MONTH).sum(axis=1)
    monthly_vol = tuple(float(v) for v in np.sqrt(monthly * 12.0) / 100.0)

    def annual(daily_variance: float) -> float:
        return math.sqrt(daily_variance * TRADING_DAYS_PER_YEAR) / 100.0

    return VolatilityFit(
        model=MODEL_GARCH,
        fallback=False,
        fallback_reason=None,
        observations=int(values.size),
        sample_volatility=_annualised_std(values),
        current_volatility=annual(next_variance),
        long_run_volatility=annual(long_run),
        conditional_years=years,
        persistence=persistence,
        degrees_of_freedom=nu,
        params=params,
        monthly_volatility=monthly_vol,
    )

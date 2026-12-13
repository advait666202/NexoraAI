/**
 * Display formatting only. These functions change how a figure from the API looks,
 * never its value: no rounding policy beyond the display precision, no derived numbers.
 *
 * Precision rules (keep every screen consistent):
 * - AED amounts: whole dirhams, grouped (1,718,891). The currency is named once at the
 *   scope that owns it ("Amounts in AED"), not repeated on every figure.
 * - Rates and assumptions: one decimal place (8.0%).
 * - Probabilities: whole percent (36%), because they are simulation estimates.
 */

const amount = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const rate = new Intl.NumberFormat("en-GB", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const probability = new Intl.NumberFormat("en-GB", {
  style: "percent",
  maximumFractionDigits: 0,
});
const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function formatAmount(value: number): string {
  return amount.format(value);
}

export function formatRate(decimal: number): string {
  return rate.format(decimal);
}

export function formatProbability(decimal: number): string {
  // Whole percentages would show a 0.05% chance as "0%" and a 99.7% chance as "100%". Values
  // that round to either end say so instead; the value itself is never changed.
  if (decimal > 0 && decimal < 0.005) return "Less than 1%";
  if (decimal < 1 && decimal >= 0.995) return "More than 99%";
  return probability.format(decimal);
}

/** Timestamps are shown in UTC, as the API stores them, and say so. */
export function formatUtc(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${dateTime.format(date)} UTC`;
}

const years = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Fractional years from the engine (14.75 → "14.8 years"). */
export function formatYears(value: number): string {
  return `${years.format(value)} years`;
}

const calendarDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

/** A calendar date from the API ("2026-12-11" → "11 Dec 2026"). Unparseable input is shown as is. */
export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? isoDate : calendarDate.format(date);
}

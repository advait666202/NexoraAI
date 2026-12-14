"use client";

import { SyntheticDataNote } from "@/components/data-notes";
import { EvidenceReference } from "@/components/evidence-reference";
import { Tag } from "@/components/tag";
import type { Goal, RiskMetrics } from "@/lib/api/types";
import { syntheticSymbols } from "@/lib/data-sources";
import { formatDate, formatProbability, formatRate } from "@/lib/format";
import { sameGoal } from "@/lib/goal-form";
import { riskEvidence } from "@/lib/risk-evidence";
import styles from "../dashboard.module.css";

interface VolatilityModelProps {
  /** The risk agent's output from GET /runs/{id}, or null before the analysis returns it. */
  risk: RiskMetrics | null;
  /** The goal the run analysed, and the goal on screen, to say when they differ. */
  runGoal: Goal | null;
  goal: Goal | null;
}

/**
 * The volatility model behind the full analysis (GARCH or its constant fallback), with the
 * 1-year VaR, CVaR and drawdown it fed to the risk agent. Every value is the API's own; this
 * component formats them and never derives one. Nothing shows until a run returns them.
 */
export function VolatilityModel({ risk, runGoal, goal }: VolatilityModelProps) {
  const model = risk?.volatility_model ?? null;

  if (!risk || !model) {
    return (
      <div className={styles.freshness}>
        <h3>Volatility model</h3>
        <p className={styles.muted}>Reported by the full analysis; none returned yet.</p>
      </div>
    );
  }

  const otherGoal = runGoal !== null && goal !== null && !sameGoal(runGoal, goal);
  const window = model.fit_end
    ? `${model.observations} daily returns up to ${formatDate(model.fit_end)}`
    : `${model.observations} daily returns`;

  return (
    <div className={styles.freshness}>
      <h3>Volatility model</h3>
      <SyntheticDataNote symbols={syntheticSymbols({ risk })} subject="The volatility, value at risk and drawdown below" />
      <dl className={styles.freshList}>
        <div>
          <dt>Model</dt>
          <dd>
            {model.fallback ? (
              <>
                <Tag kind="provisional">Fallback</Tag> {model.model}
              </>
            ) : (
              <>
                <Tag kind="model">Model output</Tag> {model.model}
              </>
            )}
            <EvidenceReference
              subject="the volatility model, its fit window and volatilities"
              detail={riskEvidence(model, "volatility_model", "Fitted by the engine on daily returns.")}
            />
          </dd>
        </div>
        {model.fallback ? (
          <div>
            <dt>Why the fallback</dt>
            <dd>{model.fallback_reason ?? <Tag kind="provisional">Not provided by the API</Tag>}</dd>
          </div>
        ) : null}
        <div>
          <dt>Fitted on</dt>
          <dd>
            {model.series ?? <Tag kind="provisional">Series not provided by the API</Tag>}
            {", "}
            <span className="num">{window}</span>
          </dd>
        </div>
        <div>
          <dt>Volatility now</dt>
          <dd>
            <span className="num">{formatRate(model.current_volatility)}</span> a year
            {model.fallback ? ", the historical level" : ", the model's forecast for the next trading day"}
          </dd>
        </div>
        <div>
          <dt>Long-run volatility</dt>
          <dd>
            <span className="num">{formatRate(model.long_run_volatility)}</span> a year
          </dd>
        </div>
        <div>
          <dt>How the simulation uses it</dt>
          <dd>
            {model.fallback
              ? "Every simulated year uses the constant historical volatility."
              : `The first ${model.conditional_years === 1 ? "simulated year follows" : `${model.conditional_years} simulated years follow`} the forecast, then the long-run level.`}
          </dd>
        </div>
        {risk.var_1y_95 != null ? (
          <div>
            <dt>1-year value at risk (95%)</dt>
            <dd>
              <span className="num">{formatRate(risk.var_1y_95)}</span> of the amount invested
              <EvidenceReference
                subject="the 1-year value at risk"
                detail={riskEvidence(model, "var_1y_95", "A loss that 95% of simulated first years do not exceed.")}
              />
            </dd>
          </div>
        ) : null}
        {risk.cvar_1y_95 != null ? (
          <div>
            <dt>1-year conditional value at risk (95%)</dt>
            <dd>
              <span className="num">{formatRate(risk.cvar_1y_95)}</span> of the amount invested
              <EvidenceReference
                subject="the 1-year conditional value at risk"
                detail={riskEvidence(model, "cvar_1y_95", "The average loss in the worst 5% of simulated first years.")}
              />
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Largest fall from a peak</dt>
          <dd>
            <span className="num">{formatRate(risk.max_drawdown)}</span> in the fitted history
            <EvidenceReference
              subject="the largest fall from a peak"
              detail={riskEvidence(model, "max_drawdown", "From the same daily returns.")}
            />
          </dd>
        </div>
        {risk.baseline ? (
          <div>
            <dt>Against constant volatility</dt>
            <dd>
              {otherGoal ? (
                <>
                  <Tag kind="stale">For your earlier goal</Tag>{" "}
                </>
              ) : null}
              Probability of reaching the goal: <span className="num">{formatProbability(risk.p_goal_real)}</span> with
              this model, <span className="num">{formatProbability(risk.baseline.p_goal_real)}</span> at constant
              historical volatility (the baseline).
              <EvidenceReference
                subject="the comparison with constant volatility"
                detail={riskEvidence(model, "baseline", "Both simulations use the same paths and seed.")}
              />
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

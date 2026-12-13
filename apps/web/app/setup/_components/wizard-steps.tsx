"use client";

import { useState } from "react";
import { DotField } from "@/components/dots/dot-field";
import { goalTypeIcons } from "@/components/dots/shapes";
import { Tag } from "@/components/tag";
import type { GoalType, PlanAssumptions, RiskLevel } from "@/lib/api/types";
import { formatRate } from "@/lib/format";
import type { GoalErrors, GoalField, GoalFormValues } from "@/lib/goal-form";
import { GOAL_TYPE_ORDER, GOAL_TYPES, goalTypeCopy } from "@/lib/goal-types";
import styles from "../setup.module.css";

type Change = (field: GoalField, value: string) => void;
type Blur = (field: GoalField) => void;

interface FieldProps {
  values: GoalFormValues;
  errors: GoalErrors;
  onChange: Change;
  onBlur: Blur;
}

/** Quick picks for the horizon: a convenience that fills the field, never a recommendation. */
const YEAR_PICKS = [5, 10, 15, 20, 25, 30];

const RISK_OPTIONS: { value: RiskLevel; label: string; line: string }[] = [
  { value: "cautious", label: "Cautious", line: "You want smaller rises and falls in value." },
  { value: "balanced", label: "Balanced", line: "You accept moderate rises and falls in value." },
  { value: "bold", label: "Bold", line: "You accept large rises and falls in value." },
];

/**
 * First step: what the money is for. Radio cards like the risk step, each with its own dot
 * icon. Only the chosen card and the one under the pointer or focus animate; the others hold
 * a still frame, so six loops never run at once.
 */
export function GoalTypeStep({ values, errors, onChange, onBlur }: FieldProps) {
  const [active, setActive] = useState<GoalType | null>(null);
  return (
    <fieldset
      className={styles.fieldset}
      aria-describedby={errors.goal_type ? "goal_type-error" : undefined}
      aria-invalid={errors.goal_type ? true : undefined}
    >
      <legend className="visually-hidden">What you are planning for</legend>
      <div className={styles.typeOptions}>
        {GOAL_TYPE_ORDER.map((type) => {
          const copy = GOAL_TYPES[type];
          const checked = values.goal_type === type;
          return (
            <label
              key={type}
              className={`${styles.option} ${styles.typeOption}`}
              onPointerEnter={() => setActive(type)}
              onPointerLeave={() => setActive((current) => (current === type ? null : current))}
            >
              <input
                type="radio"
                name="goal_type"
                value={type}
                checked={checked}
                onChange={() => onChange("goal_type", type)}
                onFocus={() => setActive(type)}
                onBlur={() => {
                  setActive((current) => (current === type ? null : current));
                  onBlur("goal_type");
                }}
              />
              <span className={styles.typeIcon} aria-hidden="true">
                <DotField
                  shape={goalTypeIcons[type]}
                  shapeKey={type}
                  cell={3.5}
                  intro="converge"
                  introDuration={0.9}
                  running={checked || active === type}
                />
              </span>
              <span className={styles.optionText}>
                <span className={styles.optionLabel}>{copy.label}</span>
                <span className={styles.optionLine}>{copy.line}</span>
              </span>
              <span className={styles.optionRadio} aria-hidden="true" />
            </label>
          );
        })}
      </div>
      <FieldError id="goal_type-error" message={errors.goal_type} />
    </fieldset>
  );
}

export function GoalStep(props: FieldProps) {
  const copy = goalTypeCopy(props.values.goal_type);
  return (
    <NumberField
      {...props}
      name="target_amount"
      label="Savings goal"
      help={copy.amountHelp}
      unit="AED"
      placeholder="1,000,000"
      primary
    />
  );
}

export function HorizonStep(props: FieldProps) {
  const { values, onChange } = props;
  const copy = goalTypeCopy(values.goal_type);
  return (
    <>
      <div className={styles.picks} role="group" aria-label="Common horizons">
        {YEAR_PICKS.map((years) => (
          <button
            key={years}
            type="button"
            className={styles.pick}
            aria-pressed={values.years.trim() === String(years)}
            onClick={() => onChange("years", String(years))}
          >
            <span className="num">{years}</span> years
          </button>
        ))}
      </div>
      <NumberField
        {...props}
        name="years"
        label="Time horizon"
        help={copy.horizonHelp}
        unit="years"
        unitAfter
        placeholder="20"
        inputMode="numeric"
      />
    </>
  );
}

export function PositionStep(props: FieldProps) {
  const copy = goalTypeCopy(props.values.goal_type);
  return (
    <div className={styles.fieldPair}>
      <NumberField
        {...props}
        name="current_savings"
        label="Current savings"
        help={copy.savingsHelp}
        unit="AED"
        placeholder="0"
      />
      <NumberField
        {...props}
        name="monthly_saving"
        label="Monthly contribution"
        help="Added at the end of each month. Leave empty for 0."
        unit="AED"
        placeholder="0"
      />
    </div>
  );
}

export function RiskStep({ values, errors, onChange, onBlur }: FieldProps) {
  return (
    <>
      <fieldset
        className={styles.fieldset}
        aria-describedby={errors.risk_comfort ? "risk_comfort-error" : undefined}
        aria-invalid={errors.risk_comfort ? true : undefined}
      >
        <legend className="visually-hidden">Risk comfort</legend>
        <div className={styles.options}>
          {RISK_OPTIONS.map((option) => (
            <label key={option.value} className={styles.option}>
              <input
                type="radio"
                name="risk_comfort"
                value={option.value}
                checked={values.risk_comfort === option.value}
                onChange={() => onChange("risk_comfort", option.value)}
                onBlur={() => onBlur("risk_comfort")}
              />
              <span className={styles.optionRadio} aria-hidden="true" />
              <span className={styles.optionText}>
                <span className={styles.optionLabel}>{option.label}</span>
                <span className={styles.optionLine}>{option.line}</span>
              </span>
            </label>
          ))}
        </div>
        <FieldError id="risk_comfort-error" message={errors.risk_comfort} />
      </fieldset>

      <div className={styles.field}>
        <label htmlFor="exclusions" className={styles.label}>
          Exclusions <span className={styles.optional}>Optional</span>
        </label>
        <p id="exclusions-help" className={styles.help}>
          Ticker symbols or sectors you do not want to hold, separated by commas. For example:
          tobacco, ADNOCDIST.
        </p>
        <input
          id="exclusions"
          name="exclusions"
          className={styles.input}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={values.exclusions}
          aria-describedby={errors.exclusions ? "exclusions-error exclusions-help" : "exclusions-help"}
          aria-invalid={errors.exclusions ? true : undefined}
          onChange={(event) => onChange("exclusions", event.target.value)}
          onBlur={() => onBlur("exclusions")}
        />
        <FieldError id="exclusions-error" message={errors.exclusions} />
      </div>
    </>
  );
}

/** Planning assumptions supplied with the preview: read-only (request A9 would make them inputs). */
export function Assumptions({ assumptions }: { assumptions: PlanAssumptions | null }) {
  return (
    <section className={styles.assumptions} aria-labelledby="assumptions-heading">
      <div className={styles.sectionHead}>
        <h2 id="assumptions-heading" className={styles.blockTitle}>
          Planning assumptions
        </h2>
        <Tag kind="assumption">Supplied by Nexora</Tag>
      </div>
      <p className={styles.help}>
        Not your inputs. Nexora supplies them with the preview and every estimate depends on them.
      </p>
      <dl className={styles.assumptionList}>
        {(
          [
            ["Expected return", assumptions?.annual_rate],
            ["Inflation", assumptions?.inflation],
            ["Volatility", assumptions?.volatility],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="num">
              {value === undefined ? (
                <span className={styles.pending}>Shown with the preview</span>
              ) : (
                <>{formatRate(value)} a year</>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface NumberFieldProps extends FieldProps {
  name: Exclude<GoalField, "goal_type" | "risk_comfort" | "exclusions">;
  label: string;
  help: string;
  unit: string;
  unitAfter?: boolean;
  placeholder: string;
  inputMode?: "decimal" | "numeric";
  primary?: boolean;
}

function NumberField({
  name,
  label,
  help,
  unit,
  unitAfter = false,
  placeholder,
  inputMode = "decimal",
  primary = false,
  values,
  errors,
  onChange,
  onBlur,
}: NumberFieldProps) {
  const helpId = `${name}-help`;
  const errorId = `${name}-error`;
  const error = errors[name];
  return (
    <div className={styles.field}>
      <label htmlFor={name} className={styles.label}>
        {label}
        <span className="visually-hidden">, in {unit}</span>
      </label>
      <p id={helpId} className={styles.help}>
        {help}
      </p>
      <div className={styles.inputGroup} data-primary={primary ? "" : undefined} data-invalid={error ? "" : undefined}>
        {!unitAfter && (
          <span className={styles.unit} aria-hidden="true">
            {unit}
          </span>
        )}
        <input
          id={name}
          name={name}
          className={`${styles.input} ${styles.numberInput} num`}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          placeholder={placeholder}
          value={values[name]}
          aria-describedby={error ? `${errorId} ${helpId}` : helpId}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(name, event.target.value)}
          onBlur={() => onBlur(name)}
        />
        {unitAfter && (
          <span className={styles.unit} aria-hidden="true">
            {unit}
          </span>
        )}
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className={styles.error}>
      {message}
    </p>
  );
}

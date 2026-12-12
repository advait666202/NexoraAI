"use client";

import type { Ref } from "react";
import { Tag } from "@/components/tag";
import type { PreviewAssumptions } from "@/lib/api/provisional";
import type { RiskLevel } from "@/lib/api/types";
import { formatRate } from "@/lib/format";
import type { GoalErrors, GoalField, GoalFormValues } from "@/lib/goal-form";
import styles from "../setup.module.css";

const RISK_OPTIONS: { value: RiskLevel; label: string }[] = [
  { value: "cautious", label: "Cautious" },
  { value: "balanced", label: "Balanced" },
  { value: "bold", label: "Bold" },
];

interface GoalFormProps {
  ref?: Ref<HTMLFormElement>;
  values: GoalFormValues;
  errors: GoalErrors;
  /** Assumptions from the latest preview response, or null before one arrives. */
  assumptions: PreviewAssumptions | null;
  onChange: (field: GoalField, value: string) => void;
  onBlur: (field: GoalField) => void;
  onSubmit: () => void;
}

/** design.md 7.1: the goal amount first, then labelled planning sections. */
export function GoalForm({ ref, values, errors, assumptions, onChange, onBlur, onSubmit }: GoalFormProps) {
  const field = { values, errors, onChange, onBlur };
  return (
    <form
      id="goal-form"
      ref={ref}
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <section className={styles.formSection} aria-labelledby="section-goal">
        <h2 id="section-goal" className={styles.sectionTitle}>
          Your goal
        </h2>
        <NumberField
          {...field}
          name="target_amount"
          label="Savings goal"
          help="The amount you want to reach, in today's money."
          unit="AED"
          placeholder="1,000,000"
          primary
        />
        <NumberField
          {...field}
          name="years"
          label="Time horizon"
          help="Whole years, from 1 to 50."
          unit="years"
          unitAfter
          placeholder="20"
          inputMode="numeric"
        />
      </section>

      <section className={styles.formSection} aria-labelledby="section-position">
        <h2 id="section-position" className={styles.sectionTitle}>
          Where you are today
        </h2>
        <div className={styles.fieldPair}>
          <NumberField
            {...field}
            name="current_savings"
            label="Current savings"
            help="Already invested. Leave empty for 0."
            unit="AED"
            placeholder="0"
          />
          <NumberField
            {...field}
            name="monthly_saving"
            label="Monthly contribution"
            help="Added at the end of each month. Leave empty for 0."
            unit="AED"
            placeholder="0"
          />
        </div>
      </section>

      <section className={styles.formSection} aria-labelledby="section-preferences">
        <h2 id="section-preferences" className={styles.sectionTitle}>
          Risk and preferences
        </h2>
        <fieldset
          className={styles.fieldset}
          aria-describedby={errors.risk_comfort ? "risk_comfort-error risk_comfort-help" : "risk_comfort-help"}
          aria-invalid={errors.risk_comfort ? true : undefined}
        >
          <legend className={styles.label}>Risk comfort</legend>
          <p id="risk_comfort-help" className={styles.help}>
            How much rise and fall in value you are willing to accept.
          </p>
          <div className={styles.segmented}>
            {RISK_OPTIONS.map((option) => (
              <label key={option.value} className={styles.segment}>
                <input
                  type="radio"
                  name="risk_comfort"
                  value={option.value}
                  checked={values.risk_comfort === option.value}
                  onChange={() => onChange("risk_comfort", option.value)}
                  onBlur={() => onBlur("risk_comfort")}
                />
                <span>{option.label}</span>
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
      </section>

      <section className={styles.formSection} aria-labelledby="section-assumptions">
        <div className={styles.sectionHead}>
          <h2 id="section-assumptions" className={styles.sectionTitle}>
            Planning assumptions
          </h2>
          <Tag kind="assumption">Supplied by Nexora</Tag>
        </div>
        <p className={styles.help}>
          These are not your inputs. Nexora supplies them with the preview, and every estimate
          depends on them. This version does not let you change them.
        </p>
        <dl className={styles.assumptionList}>
          <Assumption label="Expected return" value={assumptions?.annual_rate} />
          <Assumption label="Inflation" value={assumptions?.inflation} />
          <Assumption label="Volatility" value={assumptions?.volatility} />
        </dl>
      </section>
    </form>
  );
}

function Assumption({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="num">
        {value === undefined ? (
          <span className={styles.pending}>Shown with the preview</span>
        ) : (
          <>{formatRate(value)} a year</>
        )}
      </dd>
    </div>
  );
}

interface NumberFieldProps {
  name: Exclude<GoalField, "risk_comfort" | "exclusions">;
  label: string;
  help: string;
  unit: string;
  unitAfter?: boolean;
  placeholder: string;
  inputMode?: "decimal" | "numeric";
  primary?: boolean;
  values: GoalFormValues;
  errors: GoalErrors;
  onChange: (field: GoalField, value: string) => void;
  onBlur: (field: GoalField) => void;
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
      <div
        className={styles.inputGroup}
        data-primary={primary ? "" : undefined}
        data-invalid={error ? "" : undefined}
      >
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

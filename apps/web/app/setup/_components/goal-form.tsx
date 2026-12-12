"use client";

import type { Ref } from "react";
import type { RiskLevel } from "@/lib/api/types";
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
  onChange: (field: GoalField, value: string) => void;
  onBlur: (field: GoalField) => void;
  onSubmit: () => void;
}

export function GoalForm({ ref, values, errors, onChange, onBlur, onSubmit }: GoalFormProps) {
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
      <AmountField
        name="target_amount"
        label="Goal amount"
        help="In today's money. Nexora tests it before and after inflation."
        unit="AED"
        placeholder="1,000,000"
        value={values.target_amount}
        error={errors.target_amount}
        onChange={onChange}
        onBlur={onBlur}
      />
      <AmountField
        name="years"
        label="Years to invest"
        help="Whole years, from 1 to 50."
        unit="years"
        unitAfter
        placeholder="20"
        inputMode="numeric"
        value={values.years}
        error={errors.years}
        onChange={onChange}
        onBlur={onBlur}
      />
      <AmountField
        name="current_savings"
        label="Savings invested today"
        help="Leave empty if you are starting from 0."
        unit="AED"
        placeholder="0"
        value={values.current_savings}
        error={errors.current_savings}
        onChange={onChange}
        onBlur={onBlur}
      />
      <AmountField
        name="monthly_saving"
        label="Added every month"
        help="Paid in at the end of each month. Leave empty for 0."
        unit="AED"
        placeholder="0"
        value={values.monthly_saving}
        error={errors.monthly_saving}
        onChange={onChange}
        onBlur={onBlur}
      />

      <fieldset
        className={styles.fieldset}
        aria-describedby={errors.risk_comfort ? "risk_comfort-error risk_comfort-help" : "risk_comfort-help"}
        aria-invalid={errors.risk_comfort ? true : undefined}
      >
        <legend className={styles.label}>Risk comfort</legend>
        <p id="risk_comfort-help" className={styles.help}>
          How much ups and downs in value you are willing to accept.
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
          Exclusions <span className={styles.optional}>optional</span>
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
    </form>
  );
}

interface AmountFieldProps {
  name: Exclude<GoalField, "risk_comfort" | "exclusions">;
  label: string;
  help: string;
  unit: string;
  unitAfter?: boolean;
  placeholder: string;
  inputMode?: "decimal" | "numeric";
  value: string;
  error?: string;
  onChange: (field: GoalField, value: string) => void;
  onBlur: (field: GoalField) => void;
}

function AmountField({
  name,
  label,
  help,
  unit,
  unitAfter = false,
  placeholder,
  inputMode = "decimal",
  value,
  error,
  onChange,
  onBlur,
}: AmountFieldProps) {
  const helpId = `${name}-help`;
  const errorId = `${name}-error`;
  return (
    <div className={styles.field}>
      <label htmlFor={name} className={styles.label}>
        {label}
        <span className="visually-hidden">, in {unit}</span>
      </label>
      <p id={helpId} className={styles.help}>
        {help}
      </p>
      <div className={styles.inputGroup} data-invalid={error ? "" : undefined}>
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
          value={value}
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

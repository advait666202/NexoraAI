import { Tag } from "@/components/tag";
import { USE_MOCKS } from "@/lib/api/mode";
import type { AssistantCitation, AssistantFigure, AssistantReply } from "@/lib/api/types";
import { formatAmount, formatProbability, formatRate, formatUtc, formatYears } from "@/lib/format";
import styles from "./advisor.module.css";

/** Display formatting only: every value arrives from the API as it is shown. */
function formatFigure(figure: AssistantFigure): string {
  switch (figure.unit) {
    case "AED":
      return `AED ${formatAmount(figure.value)}`;
    case "probability":
      return formatProbability(figure.value);
    case "rate":
      return formatRate(figure.value);
    case "years":
      return formatYears(figure.value);
  }
}

/** Paragraphs are separated by a blank line; a paragraph of "- " lines is a list. */
function Text({ text }: { text: string }) {
  return text.split("\n\n").map((paragraph, index) => {
    const lines = paragraph.split("\n");
    if (lines.every((line) => line.startsWith("- "))) {
      return (
        <ul key={index} className={styles.lines}>
          {lines.map((line) => (
            <li key={line}>{line.slice(2)}</li>
          ))}
        </ul>
      );
    }
    if (lines.length > 1 && lines.slice(1).every((line) => line.startsWith("- "))) {
      const [lead, ...items] = lines;
      return (
        <div key={index}>
          <p>{lead}</p>
          <ul className={styles.lines}>
            {items.map((item) => (
              <li key={item}>{item.slice(2)}</li>
            ))}
          </ul>
        </div>
      );
    }
    return <p key={index}>{paragraph}</p>;
  });
}

function EvidenceChip({ citation, number }: { citation: AssistantCitation; number: number }) {
  return (
    <details className={styles.chip}>
      <summary>
        <span className={styles.chipNum} aria-hidden="true">
          {number}
        </span>
        <span className="visually-hidden">Evidence {number}: </span>
        <span className={styles.chipSource}>{citation.claim}</span>
      </summary>
      <dl className={styles.chipList}>
        <div>
          <dt>Source</dt>
          <dd>{citation.source}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{citation.date ? formatUtc(citation.date) : <Tag kind="provisional">Not provided by the API</Tag>}</dd>
        </div>
        <div>
          <dt>Link</dt>
          <dd>
            {citation.url ? (
              <a href={citation.url} target="_blank" rel="noopener noreferrer">
                Open the source<span className="visually-hidden"> for evidence {number} (opens in a new tab)</span>
              </a>
            ) : citation.source.startsWith("Nexora engine") ? (
              "None. The engine computed this; there is no external source."
            ) : (
              "None given."
            )}
          </dd>
        </div>
      </dl>
    </details>
  );
}

interface AdvisorReplyProps {
  reply: AssistantReply;
  /** The goal changed since this answer: its figures are for the earlier goal. */
  stale: boolean;
  onAsk: (question: string) => void;
  busy: boolean;
}

/**
 * One answer: the text, the engine figures (each marked and numbered to its evidence), the
 * invest-or-wait options when compared, the evidence chips and follow-up questions.
 */
export function AdvisorReply({ reply, stale, onAsk, busy }: AdvisorReplyProps) {
  const numbers = new Map(reply.citations.map((citation, index) => [citation.evidence_id, index + 1]));
  const ref = (figure: AssistantFigure) => {
    const number = numbers.get(figure.evidence_id);
    return number ? <span className={styles.ref}>Evidence {number}</span> : null;
  };
  const loose = reply.figures.filter((figure) => figure.option === null);

  return (
    <div className={styles.answer}>
      <p className={styles.who}>
        Nexora
        {reply.topic === "refusal" ? <Tag kind="provisional">Declined: regulated advice</Tag> : null}
        {stale ? <Tag kind="stale">For your earlier goal</Tag> : null}
        {USE_MOCKS ? <Tag kind="provisional">Mock data</Tag> : null}
      </p>
      <Text text={reply.text} />

      {reply.options.length > 0 ? (
        <ul className={styles.options} aria-label="Options compared by the engine">
          {reply.options.map((option) => (
            <li key={option.key} className={styles.option}>
              <div className={styles.optionHead}>
                <span className={styles.optionTitle}>{option.title}</span>
                <Tag kind="model">From the engine</Tag>
              </div>
              <p className={styles.tradeOff}>{option.trade_off}</p>
              <dl className={styles.optionFigures}>
                {reply.figures
                  .filter((figure) => figure.option === option.key)
                  .map((figure) => (
                    <div key={figure.label}>
                      <dt>{figure.label}</dt>
                      <dd>
                        <span className="num">{formatFigure(figure)}</span> {ref(figure)}
                      </dd>
                    </div>
                  ))}
              </dl>
            </li>
          ))}
        </ul>
      ) : null}

      {loose.length > 0 ? (
        <dl className={styles.figures} aria-label="Figures from the engine">
          {loose.map((figure) => (
            <div key={figure.label}>
              <dt>{figure.label}</dt>
              <dd>
                <span className={`${styles.value} num`}>{formatFigure(figure)}</span>
                <Tag kind="model">From the engine</Tag>
                {ref(figure)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {reply.citations.length > 0 ? (
        <div className={styles.citations}>
          <p className={styles.who}>Evidence</p>
          <ul className={styles.citations}>
            {reply.citations.map((citation, index) => (
              <li key={citation.evidence_id}>
                <EvidenceChip citation={citation} number={index + 1} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {reply.llm_used ? (
        <p className={styles.meta}>
          A language model wrote the last paragraph to explain the idea. It contains no figures.
        </p>
      ) : null}

      {reply.suggestions.length > 0 ? (
        <div className={styles.group}>
          <p className={styles.groupTitle}>Ask next</p>
          <ul className={styles.questions}>
            {reply.suggestions.map((question) => (
              <li key={question}>
                <button type="button" className={styles.question} onClick={() => onAsk(question)} disabled={busy}>
                  {question}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

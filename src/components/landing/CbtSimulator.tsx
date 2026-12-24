import { useState } from "react";
import { IconCheck, IconRefresh, IconX } from "@tabler/icons-react";
import { EXAM_DEMOS, type DemoExam } from "./exam-demos";

// A local preview only. The full timed test still lives at /simulator/live.
export function CbtSimulator({ exam }: { exam: DemoExam }) {
  const demo = EXAM_DEMOS[exam];
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const correct = choice === demo.answer;
  return (
    <div className="ed-question">
      <div className="ed-between">
        <span>
          {demo.short} · {demo.sections[demo.activeSection]}
        </span>
        <span className="text-muted-foreground">Sample question</span>
      </div>
      <fieldset>
        <legend>{demo.question}</legend>
        {demo.options.map((option, i) => {
          const right = checked && demo.answer === i;
          const wrong = checked && choice === i && !correct;
          return (
            <label key={option} data-state={right ? "right" : wrong ? "wrong" : undefined}>
              <input
                className="sr-only"
                type="radio"
                name="sample"
                value={i}
                checked={choice === i}
                disabled={checked}
                onChange={() => setChoice(i)}
              />
              <b>{String.fromCharCode(65 + i)}</b> {option}
              {right && <IconCheck size={18} aria-label="Correct option" />}
              {wrong && <IconX size={18} aria-label="Incorrect option" />}
            </label>
          );
        })}
      </fieldset>
      <div role="status">
        {checked && (
          <p>
            <strong>
              {correct
                ? "Correct!"
                : "The answer is " + String.fromCharCode(65 + demo.answer) + "."}
            </strong>{" "}
            {demo.explanation}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={choice === null}
        onClick={() => {
          if (checked) setChoice(null);
          setChecked(!checked);
        }}
      >
        {checked ? (
          <>
            Try again <IconRefresh size={16} />
          </>
        ) : (
          "Check answer"
        )}
      </button>
    </div>
  );
}

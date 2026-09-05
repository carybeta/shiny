import type { Issue, UserAnswer } from '../types'

const SCALE: { value: -2 | -1 | 0 | 1 | 2; label: string }[] = [
  { value: -2, label: 'Strongly disagree' },
  { value: -1, label: 'Disagree' },
  { value: 0, label: 'Neutral' },
  { value: 1, label: 'Agree' },
  { value: 2, label: 'Strongly agree' },
]

const IMPORTANCE: { value: 1 | 2 | 3; label: string }[] = [
  { value: 1, label: 'A little' },
  { value: 2, label: 'Somewhat' },
  { value: 3, label: 'A lot' },
]

interface Props {
  issue: Issue
  answer: UserAnswer
  onAnswer: (value: UserAnswer['value']) => void
  onImportance: (importance: UserAnswer['importance']) => void
}

export function IssueQuestion({ issue, answer, onAnswer, onImportance }: Props) {
  return (
    <fieldset className="cc-question">
      <legend>
        <span className="cc-question-label">{issue.label}</span>
        <span className="cc-question-prompt">{issue.prompt}</span>
      </legend>

      <div className="cc-scale" role="radiogroup" aria-label={issue.prompt}>
        {SCALE.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={answer.value === opt.value}
            className={`cc-scale-btn${answer.value === opt.value ? ' selected' : ''}`}
            onClick={() => onAnswer(opt.value)}
          >
            {opt.label}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={answer.value === null}
          className={`cc-scale-btn cc-skip${answer.value === null ? ' selected' : ''}`}
          onClick={() => onAnswer(null)}
        >
          No strong view / skip
        </button>
      </div>

      {answer.value !== null && (
        <div className="cc-importance">
          <span>How much should this matter?</span>
          <div role="radiogroup" aria-label={`Importance of ${issue.label}`}>
            {IMPORTANCE.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={answer.importance === opt.value}
                className={`cc-importance-btn${answer.importance === opt.value ? ' selected' : ''}`}
                onClick={() => onImportance(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  )
}

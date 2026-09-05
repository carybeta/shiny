import type { Issue, UserAnswer } from '../types'
import { IssueQuestion } from './IssueQuestion'

interface Props {
  issues: Issue[]
  answers: UserAnswer[]
  answeredCount: number
  onAnswer: (issueId: string, value: UserAnswer['value']) => void
  onImportance: (issueId: string, importance: UserAnswer['importance']) => void
  onSubmit: () => void
  onBack: () => void
}

export function QuizView({
  issues,
  answers,
  answeredCount,
  onAnswer,
  onImportance,
  onSubmit,
  onBack,
}: Props) {
  const answerById = new Map(answers.map((a) => [a.issueId, a]))

  return (
    <div className="cc-panel">
      <button type="button" className="cc-link-button" onClick={onBack}>
        ← Choose a different race
      </button>
      <h2>Where do you stand?</h2>
      <p className="cc-subtitle">
        These are neutral policy statements, not candidate quotes. Skip any
        you don't have a view on — skipped questions won't count against or
        for any candidate.
      </p>
      <p className="cc-progress" aria-live="polite">
        {answeredCount} of {issues.length} answered
      </p>

      {issues.map((issue) => {
        const answer = answerById.get(issue.id)
        if (!answer) return null
        return (
          <IssueQuestion
            key={issue.id}
            issue={issue}
            answer={answer}
            onAnswer={(value) => onAnswer(issue.id, value)}
            onImportance={(importance) => onImportance(issue.id, importance)}
          />
        )
      })}

      <button
        type="button"
        className="cc-primary-button"
        disabled={answeredCount === 0}
        onClick={onSubmit}
      >
        See my matches
      </button>
    </div>
  )
}

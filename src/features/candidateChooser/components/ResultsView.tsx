import type { CandidateMatch, Issue } from '../types'
import { CandidateCard } from './CandidateCard'
import { Disclaimer } from './Disclaimer'

interface Props {
  results: CandidateMatch[]
  issues: Issue[]
  onBack: () => void
  onRestart: () => void
}

export function ResultsView({ results, issues, onBack, onRestart }: Props) {
  const issuesById = new Map(issues.map((i) => [i.id, i]))

  return (
    <div className="cc-panel">
      <button type="button" className="cc-link-button" onClick={onBack}>
        ← Edit my answers
      </button>
      <h2>Your matches</h2>
      <Disclaimer />

      <div className="cc-results-grid">
        {results.map((match) => (
          <CandidateCard key={match.candidate.id} match={match} issuesById={issuesById} />
        ))}
      </div>

      <button type="button" className="cc-link-button" onClick={onRestart}>
        Start over with a different race
      </button>
    </div>
  )
}

import { useState } from 'react'
import type { CandidateMatch, Issue } from '../types'
import { positionLabel } from '../lib/labels'

interface Props {
  match: CandidateMatch
  issuesById: Map<string, Issue>
}

export function CandidateCard({ match, issuesById }: Props) {
  const [expanded, setExpanded] = useState(false)
  const { candidate, overallPct, perIssue, unratedByCandidate } = match

  return (
    <article className="cc-card">
      <header className="cc-card-header">
        <div>
          <h3>{candidate.name}</h3>
          <p className="cc-card-meta">
            {candidate.party}
            {candidate.incumbent ? ' · Incumbent' : ''}
          </p>
        </div>
        <div className="cc-score" aria-label={`${overallPct ?? 'no'}% alignment`}>
          {overallPct === null ? '—' : `${overallPct}%`}
          <span className="cc-score-label">alignment</span>
        </div>
      </header>

      {unratedByCandidate > 0 && (
        <p className="cc-card-note">
          No stated position on {unratedByCandidate}{' '}
          {unratedByCandidate === 1 ? 'issue' : 'issues'} you rated — excluded
          from the score.
        </p>
      )}

      <a
        className="cc-link-button"
        href={candidate.website}
        target="_blank"
        rel="noreferrer noopener"
      >
        View official platform ↗
      </a>

      <button
        type="button"
        className="cc-link-button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
      >
        {expanded ? 'Hide' : 'Show'} issue-by-issue breakdown
      </button>

      {expanded && (
        <ul className="cc-breakdown">
          {perIssue.map((row) => {
            const issue = issuesById.get(row.issueId)
            const stance = candidate.stances.find((s) => s.issueId === row.issueId)
            return (
              <li key={row.issueId} className="cc-breakdown-row">
                <div className="cc-breakdown-top">
                  <span className="cc-breakdown-issue">{issue?.label ?? row.issueId}</span>
                  <span className="cc-breakdown-agreement">
                    {row.agreementPct === null ? 'n/a' : `${row.agreementPct}% match`}
                  </span>
                </div>
                <p className="cc-breakdown-position">
                  {positionLabel(row.candidatePosition)}
                  {stance ? `: ${stance.summary}` : ''}
                </p>
                {stance && stance.position !== 'no_position' && (
                  <a
                    className="cc-source-link"
                    href={stance.sourceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Source ({stance.sourceDate}) ↗
                  </a>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </article>
  )
}

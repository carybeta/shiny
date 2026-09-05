import type {
  Candidate,
  CandidateMatch,
  IssueBreakdown,
  StancePosition,
  UserAnswer,
} from '../types'

const POSITION_VALUE: Record<Exclude<StancePosition, 'no_position'>, number> = {
  oppose: -2,
  lean_oppose: -1,
  neutral: 0,
  lean_support: 1,
  support: 2,
}

const MAX_SCALE_DISTANCE = 4 // distance between -2 and 2

/** Agreement between a user's answer and a candidate's stance, as 0-100. */
function agreementPct(userValue: number, candidateValue: number): number {
  const distance = Math.abs(userValue - candidateValue)
  return Math.round(((MAX_SCALE_DISTANCE - distance) / MAX_SCALE_DISTANCE) * 100)
}

/**
 * Computes how well a candidate aligns with a user's answers.
 *
 * Issues the user skipped, and issues the candidate has no recorded
 * position on, are excluded from the score entirely rather than counted
 * as disagreement — the tool never guesses at a position that wasn't
 * stated, in either direction.
 */
export function matchCandidate(
  answers: UserAnswer[],
  candidate: Candidate,
): CandidateMatch {
  const stanceByIssue = new Map(candidate.stances.map((s) => [s.issueId, s]))

  let weightedSum = 0
  let weightTotal = 0
  let unratedByCandidate = 0
  const perIssue: IssueBreakdown[] = []

  for (const answer of answers) {
    const stance = stanceByIssue.get(answer.issueId)
    const candidatePosition = stance?.position ?? 'no_position'

    if (answer.value === null || candidatePosition === 'no_position') {
      if (answer.value !== null && candidatePosition === 'no_position') {
        unratedByCandidate += 1
      }
      perIssue.push({
        issueId: answer.issueId,
        agreementPct: null,
        userValue: answer.value,
        candidatePosition,
      })
      continue
    }

    const pct = agreementPct(answer.value, POSITION_VALUE[candidatePosition])
    weightedSum += pct * answer.importance
    weightTotal += answer.importance

    perIssue.push({
      issueId: answer.issueId,
      agreementPct: pct,
      userValue: answer.value,
      candidatePosition,
    })
  }

  const overallPct = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : null

  return { candidate, overallPct, perIssue, unratedByCandidate }
}

/**
 * Ranks candidates by overall alignment, most-aligned first. Candidates
 * with no comparable answers sort last rather than being dropped, so an
 * unanswered quiz still shows every candidate.
 */
export function matchCandidates(
  answers: UserAnswer[],
  candidates: Candidate[],
): CandidateMatch[] {
  return candidates
    .map((c) => matchCandidate(answers, c))
    .sort((a, b) => (b.overallPct ?? -1) - (a.overallPct ?? -1))
}

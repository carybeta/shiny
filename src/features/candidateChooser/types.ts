/**
 * Data model for the Candidate Match feature.
 *
 * Design intent: every stance is sourced and dated so the UI can show its
 * provenance, and "no stated position" is a first-class value (never
 * inferred) so the tool never puts words in a candidate's mouth.
 */

export type StancePosition =
  | 'support'
  | 'lean_support'
  | 'neutral'
  | 'lean_oppose'
  | 'oppose'
  | 'no_position'

export interface Issue {
  id: string
  label: string
  /** Neutral, non-leading question presented to the user during the quiz. */
  prompt: string
  description: string
}

export interface Stance {
  issueId: string
  position: StancePosition
  /** Short, factual summary of the candidate's stated position. */
  summary: string
  /** Link to the primary source (candidate site, voting record, interview, etc). */
  sourceUrl: string
  sourceDate: string
}

export interface Candidate {
  id: string
  raceId: string
  name: string
  party: string
  incumbent: boolean
  website: string
  stances: Stance[]
}

export interface Race {
  id: string
  office: string
  jurisdiction: string
  electionDate: string
}

/** User's answer to one issue question. `null` means "skipped / no strong view". */
export interface UserAnswer {
  issueId: string
  /** Same scale as StancePosition, minus no_position. */
  value: -2 | -1 | 0 | 1 | 2 | null
  /** How much this issue should weigh in the match, 1 (a little) to 3 (a lot). */
  importance: 1 | 2 | 3
}

export interface IssueBreakdown {
  issueId: string
  agreementPct: number | null
  userValue: UserAnswer['value']
  candidatePosition: StancePosition
}

export interface CandidateMatch {
  candidate: Candidate
  /** 0-100, or null if no comparable issues were answered. */
  overallPct: number | null
  perIssue: IssueBreakdown[]
  /** Issues the user rated but the candidate has no recorded position on. */
  unratedByCandidate: number
}

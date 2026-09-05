import { describe, expect, it } from 'vitest'
import type { Candidate, UserAnswer } from '../types'
import { matchCandidate, matchCandidates } from './matching'

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: 'c1',
    raceId: 'race1',
    name: 'Test Candidate',
    party: 'Independent',
    incumbent: false,
    website: 'https://example.org',
    stances: [
      { issueId: 'a', position: 'support', summary: '', sourceUrl: '', sourceDate: '' },
      { issueId: 'b', position: 'oppose', summary: '', sourceUrl: '', sourceDate: '' },
    ],
    ...overrides,
  }
}

describe('matchCandidate', () => {
  it('scores 100 when every answer exactly matches the candidate', () => {
    const answers: UserAnswer[] = [
      { issueId: 'a', value: 2, importance: 2 },
      { issueId: 'b', value: -2, importance: 2 },
    ]
    const result = matchCandidate(answers, candidate())
    expect(result.overallPct).toBe(100)
  })

  it('scores 0 when every answer is the exact opposite of the candidate', () => {
    const answers: UserAnswer[] = [
      { issueId: 'a', value: -2, importance: 1 },
      { issueId: 'b', value: 2, importance: 1 },
    ]
    const result = matchCandidate(answers, candidate())
    expect(result.overallPct).toBe(0)
  })

  it('excludes skipped questions from the score entirely', () => {
    const answers: UserAnswer[] = [
      { issueId: 'a', value: 2, importance: 3 },
      { issueId: 'b', value: null, importance: 2 },
    ]
    const result = matchCandidate(answers, candidate())
    expect(result.overallPct).toBe(100)
    expect(result.perIssue.find((p) => p.issueId === 'b')?.agreementPct).toBeNull()
  })

  it('excludes issues the candidate has no stated position on, and flags them', () => {
    const answers: UserAnswer[] = [
      { issueId: 'a', value: 2, importance: 1 },
      { issueId: 'unknown-issue', value: 2, importance: 3 },
    ]
    const result = matchCandidate(answers, candidate())
    expect(result.overallPct).toBe(100)
    expect(result.unratedByCandidate).toBe(1)
  })

  it('returns a null overall score when nothing is comparable', () => {
    const answers: UserAnswer[] = [{ issueId: 'unknown-issue', value: 2, importance: 1 }]
    const result = matchCandidate(answers, candidate())
    expect(result.overallPct).toBeNull()
  })

  it('weighs higher-importance answers more heavily', () => {
    const c = candidate({
      stances: [
        { issueId: 'a', position: 'support', summary: '', sourceUrl: '', sourceDate: '' },
        { issueId: 'b', position: 'support', summary: '', sourceUrl: '', sourceDate: '' },
      ],
    })
    // Agrees strongly (high importance) on 'a', disagrees strongly (low importance) on 'b'.
    const answers: UserAnswer[] = [
      { issueId: 'a', value: 2, importance: 3 },
      { issueId: 'b', value: -2, importance: 1 },
    ]
    const result = matchCandidate(answers, c)
    // Weighted average of 100 (w=3) and 0 (w=1) => 75, not the unweighted 50.
    expect(result.overallPct).toBe(75)
  })
})

describe('matchCandidates', () => {
  it('sorts most-aligned candidate first', () => {
    const aligned = candidate({ id: 'aligned' })
    const opposite = candidate({
      id: 'opposite',
      stances: [
        { issueId: 'a', position: 'oppose', summary: '', sourceUrl: '', sourceDate: '' },
        { issueId: 'b', position: 'support', summary: '', sourceUrl: '', sourceDate: '' },
      ],
    })
    const answers: UserAnswer[] = [
      { issueId: 'a', value: 2, importance: 2 },
      { issueId: 'b', value: -2, importance: 2 },
    ]
    const [first, second] = matchCandidates(answers, [opposite, aligned])
    expect(first.candidate.id).toBe('aligned')
    expect(second.candidate.id).toBe('opposite')
  })

  it('keeps candidates with no comparable answers in the list, sorted last', () => {
    const noData = candidate({ id: 'no-data', stances: [] })
    const withData = candidate({ id: 'with-data' })
    const answers: UserAnswer[] = [{ issueId: 'a', value: 2, importance: 2 }]
    const results = matchCandidates(answers, [noData, withData])
    expect(results).toHaveLength(2)
    expect(results[results.length - 1].candidate.id).toBe('no-data')
  })
})

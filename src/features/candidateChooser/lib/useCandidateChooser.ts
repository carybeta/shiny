import { useMemo, useState } from 'react'
import issuesData from '../data/issues.json'
import racesData from '../data/races.json'
import { matchCandidates } from './matching'
import type { Candidate, Issue, Race, UserAnswer } from '../types'

const issues = issuesData as Issue[]
const races = racesData.races as Race[]
const allCandidates = racesData.candidates as Candidate[]

export type QuizStep = 'select-race' | 'quiz' | 'results'

function initialAnswers(): UserAnswer[] {
  return issues.map((issue) => ({ issueId: issue.id, value: null, importance: 2 }))
}

export function useCandidateChooser() {
  const [step, setStep] = useState<QuizStep>('select-race')
  const [raceId, setRaceId] = useState<string | null>(null)
  const [answers, setAnswers] = useState<UserAnswer[]>(initialAnswers)

  const candidates = useMemo(
    () => allCandidates.filter((c) => c.raceId === raceId),
    [raceId],
  )

  const results = useMemo(
    () => (step === 'results' ? matchCandidates(answers, candidates) : []),
    [step, answers, candidates],
  )

  function selectRace(id: string) {
    setRaceId(id)
    setAnswers(initialAnswers())
    setStep('quiz')
  }

  function setAnswer(issueId: string, value: UserAnswer['value']) {
    setAnswers((prev) =>
      prev.map((a) => (a.issueId === issueId ? { ...a, value } : a)),
    )
  }

  function setImportance(issueId: string, importance: UserAnswer['importance']) {
    setAnswers((prev) =>
      prev.map((a) => (a.issueId === issueId ? { ...a, importance } : a)),
    )
  }

  function submitQuiz() {
    setStep('results')
  }

  function restart() {
    setStep('select-race')
    setRaceId(null)
    setAnswers(initialAnswers())
  }

  function backToQuiz() {
    setStep('quiz')
  }

  const answeredCount = answers.filter((a) => a.value !== null).length

  return {
    step,
    races,
    raceId,
    candidates,
    issues,
    answers,
    answeredCount,
    results,
    selectRace,
    setAnswer,
    setImportance,
    submitQuiz,
    restart,
    backToQuiz,
  }
}

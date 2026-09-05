import './CandidateChooser.css'
import { QuizView } from './components/QuizView'
import { RaceSelector } from './components/RaceSelector'
import { ResultsView } from './components/ResultsView'
import { useCandidateChooser } from './lib/useCandidateChooser'

export function CandidateChooser() {
  const {
    step,
    races,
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
  } = useCandidateChooser()

  return (
    <div className="cc-root">
      {step === 'select-race' && <RaceSelector races={races} onSelect={selectRace} />}

      {step === 'quiz' && (
        <QuizView
          issues={issues}
          answers={answers}
          answeredCount={answeredCount}
          onAnswer={setAnswer}
          onImportance={setImportance}
          onSubmit={submitQuiz}
          onBack={restart}
        />
      )}

      {step === 'results' && (
        <ResultsView
          results={results}
          issues={issues}
          onBack={backToQuiz}
          onRestart={restart}
        />
      )}
    </div>
  )
}

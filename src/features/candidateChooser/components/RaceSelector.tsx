import type { Race } from '../types'

interface Props {
  races: Race[]
  onSelect: (raceId: string) => void
}

export function RaceSelector({ races, onSelect }: Props) {
  return (
    <div className="cc-panel">
      <h2>Candidate Match</h2>
      <p className="cc-subtitle">
        Answer a few questions about the issues, and see how each candidate's
        publicly stated positions line up with your own — side by side, with
        sources.
      </p>
      <h3>Choose a race</h3>
      <ul className="cc-race-list">
        {races.map((race) => (
          <li key={race.id}>
            <button
              type="button"
              className="cc-race-button"
              onClick={() => onSelect(race.id)}
            >
              <span className="cc-race-office">{race.office}</span>
              <span className="cc-race-meta">
                {race.jurisdiction} · Election {race.electionDate}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

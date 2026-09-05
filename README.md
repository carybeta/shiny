# Shiny — Candidate Match

A nonpartisan "Candidate Match" feature for a social app: users answer a
short quiz about where they stand on local issues, then see how each
candidate in a race's *publicly stated, sourced* positions line up with
their own answers — side by side, with equal formatting for every
candidate.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # matching-algorithm unit tests
npm run build    # typecheck + production build
npm run lint
```

## Where the feature lives

Everything is under `src/features/candidateChooser/`, kept independent of
the rest of the app so it can be dropped into an existing feed, profile, or
"elections hub" screen:

```
candidateChooser/
  types.ts                     data model (Race, Candidate, Stance, UserAnswer, ...)
  data/issues.json             the quiz questions
  data/races.json              sample races + candidates + sourced stances
  lib/matching.ts              pure scoring function (unit tested)
  lib/matching.test.ts
  lib/useCandidateChooser.ts   view-state hook (quiz answers, step, results)
  lib/labels.ts
  components/                  RaceSelector, QuizView, IssueQuestion,
                                ResultsView, CandidateCard, Disclaimer
  CandidateChooser.tsx          top-level component: <CandidateChooser />
  CandidateChooser.css
```

Drop `<CandidateChooser />` anywhere in the app; it's fully self-contained
(no routing or global state required).

## Why it's built this way

This is a politically sensitive feature, so several choices are
deliberate rather than incidental:

- **It matches issues, not people.** The tool never says "vote for X" or
  ranks candidates by quality — only by how closely their *stated*
  positions track the user's own answers to neutral policy statements.
  The disclaimer banner on the results screen says this explicitly.
- **"No stated position" is real data, never inferred.** If a candidate
  hasn't taken a position on an issue, that's shown as-is and excluded
  from their score (in either direction) rather than guessed at. See
  `matching.ts` — `no_position` short-circuits before any score math.
- **Every stance is sourced and dated.** Each `Stance` carries a
  `sourceUrl` and `sourceDate`, both shown in the UI next to the position,
  so a user can go verify it rather than take the app's word for it.
- **Skipping is a first-class answer.** Users can skip any question
  ("no strong view"); skipped questions are excluded from every
  candidate's score rather than defaulting to neutral (which would
  silently penalize candidates with a stated position on either side).
- **Equal visual treatment.** Every candidate renders with the same card
  layout, same fields, same link style, regardless of party or score, so
  the tool doesn't visually favor anyone.
- **Weighting is transparent and user-controlled.** Users can mark an
  issue as mattering "a little / somewhat / a lot"; that weight is the
  only thing that changes how much an issue counts, and it's visible on
  the same question, not hidden in a settings screen.

## Sample data — read before pointing this at real elections

`src/features/candidateChooser/data/races.json` is **fictional sample
data**: "Rivertown" and every candidate in it are made up, specifically so
this demo never puts words in a real person's mouth. **Do not** add real
candidates to this file by hand — a hand-typed "stance" for a real person
is exactly the kind of unsourced claim this feature is designed to avoid.

To go to production:

1. Replace `data/races.json` with data pulled from a licensed, regularly
   updated nonpartisan source (e.g. a voter-guide data API) rather than
   hand-authored JSON, and keep every stance's `sourceUrl`/`sourceDate`
   intact end-to-end.
2. Add a data-freshness check (e.g. surface `sourceDate` staleness in the
   UI, or refuse to render a race whose data hasn't been refreshed near
   the election date).
3. Have a human editorial/legal review process for how stances get
   summarized from primary sources — the `summary` field should be a
   factual paraphrase, never spin, and disputed summaries should be
   correctable.
4. Consider adding a report/feedback path so users (or campaigns) can flag
   a stance as outdated or mischaracterized.

## Extending the quiz

Add an issue to `data/issues.json` (needs `id`, `label`, a neutral
`prompt` phrased as a statement, and a `description`), then add a matching
`Stance` for it to every candidate in `data/races.json`. The scoring logic
in `matching.ts` picks it up automatically — no other code changes needed.

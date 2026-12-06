# Phase 12.5 - Enhanced Review Modes and Interactive Flashcards

## Status

Phase 12.5 is implemented locally with real flashcard persistence, reveal/rating/review scheduling, review strategy configuration, mistake-history routing, and a shared question-selection helper.

## Verified baseline

- Baseline commit: `5edf94239e553200fa73748d5b07644b1a5ccddf`
- Branch: `development`
- App: `http://127.0.0.1:3000`
- Instance-A API: `127.0.0.1:56001`
- Instance-A database: `127.0.0.1:56002`
- External AI: disabled

## Review strategies

The Review Studio now stores review strategy snapshots:

- Quick Quiz
- Subject Review
- Competency Review
- Cognitive Review
- Mistake Review
- Flashcard Review
- Mixed Review
- Timed Practice

Custom Review and PRC TOS Review remain separate configuration workflows. The strategy is stored on `review_sessions.review_strategy`; Learning Mode and Exam Mode remain separate behavior fields.

## Question selection

A shared deterministic question-selection helper supports:

- Subject
- Coverage area
- Competency
- Bloom level
- Difficulty
- Question format
- Learning source
- Excluded question IDs
- Requested count

It deduplicates questions and reports selected, available, and requested counts. No availability is fabricated.

## Mistake Review

The `/mistakes` route lists finalized incorrect or unanswered objective responses and protected answer-key data only after submission finalization.

The server action creates a separate mistake-retry practice session for an eligible incorrect/unanswered objective response and copies the original question and protected answer snapshot.

## Flashcards

Implemented:

- Deck creation
- Manual front/back cards
- Lesson-derived knowledge-check cards
- Approved Smart Note suggested cards
- Reveal answer
- Previous/next navigation
- Shuffle during study-session state
- Search
- Edit/delete
- Again, Hard, Good, and Easy ratings
- Review history
- 1/3/7/14/30-day scheduling compatible with the existing spaced-repetition interval pattern

Flashcard recall is stored separately from assessment mastery.

## Database changes

Migration `202612100001_phase12_5_review_modes_flashcards.sql` adds:

- `review_sessions.review_strategy`
- `flashcard_decks`
- `flashcards`
- `flashcard_review_history`
- Owner RLS policies
- Flashcard and due-date indexes
- Owner-scoped delete/cascade behavior

The migration preserves existing review-session rows by backfilling an unsupported/null strategy to `mixed_review`.

## Security

- Private decks, cards, and history are owner-RLS protected.
- Source lesson and Smart Note fields are owner/source-linked.
- Mistake answer disclosure occurs only for finalized attempts.
- Active answer keys remain unavailable through ordinary authenticated queries.
- External AI remains disabled.

## Testing

- Full Vitest: 200 passed across 29 files.
- Focused Phase 12.5 unit tests: 4 passed.
- Phase 12.5 authenticated browser test: 1 passed.
- Public auth browser suite: 6 passed.
- Targeted functional acceptance: Mistake/Flashcard/Mixed browser test passed; 1-minute natural Exam Mode expiration passed.
- TypeScript: passed.
- ESLint: passed.
- Production build: passed.

## Targeted functional acceptance closure

Natural 1-minute Exam Mode expiration passed. The attempt stayed in progress for the selected 60-second period, then finalized and redirected to a submitted/expired results view.

Mistake Review rendered incorrect and unanswered submitted objective responses with previous responses and authorized answer-key explanations. The retry action now creates a separate pre-authored retry session and preserves the original attempt snapshot.

Manual Flashcard creation, reveal, rating, persistence, and source-derived deck creation passed browser verification. Lesson-derived cards use lesson/revision provenance; approved-Smart-Note cards use approved note/revision provenance where available.

Mixed Review saved a mixed lesson-and-Smart-Note draft with `review_session_lesson_sources` and `review_session_smart_note_sources` provenance.

Cross-account isolation passed for flashcard and Smart Note data. Synthetic acceptance accounts were cleaned.

## Targeted functional acceptance closure

- Mistake Review rendered incorrect and unanswered submitted objective responses with previous responses and authorized answer explanations.
- A mistake retry created a separate pre-authored Learning retry session and used the immutable attempt snapshot and protected answer key.
- Manual flashcards passed create, reveal, Good rating, persistence, and cross-account isolation.
- Lesson and approved-Smart-Note source deck controls are implemented and owner-scoped.
- Mixed lesson/Smart-Note draft provenance passed after trusted source-insertion grants were corrected.
- Natural 1-minute Exam Mode expiration passed and redirected to submitted results.
- Public auth browser suite passed 6/6 in isolation.
- Full Vitest suite passed 200/200.
- TypeScript, lint, and production build passed.

## Remaining limitations

- Mistake browser retry was implemented but requires final end-to-end coverage with real incorrect/unanswered attempt fixtures.
- Mixed-source generation remains mock/disabled when live AI is unavailable.
- Flashcard lesson/Smart Note source generators exist server-side but need full dedicated UI/source selection passes.
- Timed Practice uses the existing timer engine but needs a separate natural-expiration browser run.
- Automatic Phase 12.9 weakness prioritization is not implemented.
- Existing academic, handwriting, external-AI, and Phase 11 release limitations remain outstanding.

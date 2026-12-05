# Fitness app design

A personal strength and conditioning app. A coach writes the program and sends it to you as a file, you import it, train from it set by set, and send your log back as a file. There is no hosted backend and no sign-in. The visual prototype is at [docs/fitness-app-visual.html](fitness-app-visual.html) (v7, a phone-first web app; not yet clicked through in a browser).

## Terms

- **Program**: the multi-week plan: weeks, training days, and the exercises with their sets, reps and loads. Avoid: routine, workout plan.
- **Session**: one training day actually performed, with the sets logged against it. Avoid: workout.
- **Set**: one group of repetitions at a load, such as 5 reps at 100 kg. Avoid: round.
- **Athlete**: the person training, which is you in this app. Avoid: user, client.
- **Coach**: the person who writes and reviews programs, with a separate role from the athlete. Avoid: trainer.

## Why

"I want a fitness app where I can add my strength and conditioning program, then train from it and track what I do."

## Locked decisions

None. No question in this grill was marked durable, so every decision is listed under Routine choices.

## Routine choices

- **Q1 Who is the first version for?** B: me plus my coach. I log sets, and a coach writes and reviews the program. Recommendation was A (just me); the choice adds a coach role. Rejected: A (just me, data stored locally) and C (public app with sign-ups).
- **Q2 How does a program get into the app?** A: structured builder, weeks to days to exercises to sets with reps and load, reusable as a template. Matches the recommendation. Rejected: B (free-text note per session) and C (import the spreadsheet, then edit).
- **Q3 What should one logged set capture?** A, B and C: exercise, set number, reps and load; RPE or RIR per set; a note per exercise or session. Recommendation was A and C; the choice adds B (RPE or RIR). Rejected: D (bodyweight and readiness before the session).
- **Q4 How is a program laid out over time?** A: fixed block of weeks, each week has named days, and a block has a start and an end. Matches the recommendation. The number of days per week is not fixed; the coach adds and removes days. Rejected: B (rotating days) and C (calendar plan).
- **Q5 How should the app pick the next load?** B: double progression. Hit the top of the rep range on every set, and the next session adds a set increment. Matches the recommendation. Rejected: A (log only) and C (percentage of a tested 1RM).
- **Q6 How does a program reach you from your coach?** B: export and import. The coach sends a program file, you import it, and you send your log back as a file. Reopened once after Q10 changed the direction; confirmed as B. Rejected: A (invite and live share, which needs a backend and sign-in) and C (shared account).
- **Q7 What should the coach be able to do?** A, B and C: write and edit the program; see logged sessions and leave comments; see progress charts across weeks. Recommendation was A and B; the choice adds C (progress charts). Rejected: D (manage several athletes from a roster).
- **Q8 Where do the progression rules live?** B: one global default (such as 5 to 8 reps plus 2.5 kg) that every exercise inherits unless overridden. Matches the recommendation. Rejected: A (per exercise, set by the coach) and C (per program day).
- **Q9 How does a session run while you are training?** A: set by set, one exercise at a time, big tap targets, and a rest timer between sets. Matches the recommendation. Rejected: B (table filled in after the workout) and C (free-form logging).
- **Q10 Which hosted backend holds the program?** Answered with text: switch to export and import instead. Falls away because Q6 is B. The recommendation (managed Postgres with built-in sign-in) was not chosen; the three options were Postgres, Firebase and a self-run SQLite server.
- **Q11 How is a conditioning block logged?** B: a separate interval block with work, rest and rounds. Matches the recommendation. Rejected: A (reuse the set row with optional duration and distance) and C (free-text note with a total time).
- **Interval day detail (visual feedback, not a question):** an interval day is its own day in the week. Its exercises can be added and edited, and each exercise has its own work, rest and rounds.
- **Day structure detail (visual feedback, not a question):** the coach adds or removes training days per week with explicit Add day and Remove day actions. No fixed number of days.

## Verified facts

None. Nothing was established by exploring the codebase or the web during this grill. The explore tables shown in the page were written by the agent for discussion only.

## Risks

- **Data lives on each device.** With export and import, the athlete's log is a file sent back to the coach. If the phone or browser data is cleared before a file is sent, the log is lost. Mitigation: export the log regularly.
- **In-progress session survival (Q9).** If the phone locks or the tab leaves focus, an in-progress session has to survive. Not yet designed.
- **Suggestions from partial sessions (Q5).** A suggestion based on a missed or partial session can be too aggressive. Mitigation: an easy override and a visible last-time comparison.
- **Single default is wrong for accessory work (Q8).** Until a per-exercise override is set, the global default may fit some exercises badly.
- **Prototype not tested.** The visual has been syntax-checked only; it has not been opened in a browser or tried at phone width.

## Deferred

None. Progress charts (part of Q7) are in scope but can be built later without schema changes, per the Q7 recommendation.

## Open threads

None open. The thread on free hosted limits ended when Q10 fell away.

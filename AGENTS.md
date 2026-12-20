# Agent Instructions

The parent context is kept deliberately small. The parent routes, decides, and integrates; subagents do the reading, prototyping, implementation, and review.

## Delegation

- **Delegate substantive work to subagents.** Research, prototypes and visual explorations, codebase reading, implementation, and review all run in subagents (`scout`, `planner`, `implementer`, `spec-reviewer`, `standards-reviewer`). Prototypes run in a child so the parent stays free while they are built.
- **Keep the parent tiny.** The parent does not read whole files or trees; get compressed findings with file paths and line ranges from a `scout`.
- **Keep exploratory work out of the parent.** Electron/browser probes, screenshots, test loops, and log chasing happen in a subagent; the parent receives the outcome.
- **One writer per working tree.** Run `implementer` one at a time; parallelize read-only agents freely.
- **Write self-contained briefs.** Children start cold: goal, cwd, constraints, acceptance criteria, validation, and desired output.
- **Time-box every child.** Give ~20 min and require finish/report before 30 min; tell it to stop once acceptance criteria are green and to commit WIP or write a concise status file before timeout. Split large work before dispatch and avoid open-ended probing.
- **Recover before retrying.** On timeout inspect the child's report and uncommitted changes before any retry, never discard partial work, and name one recovery owner for the rest.
- **Bound parent diagnostics.** Cap direct diagnostic reads in the parent and require compressed decision briefs from scouts; do not read raw dumps into the parent context. See `../workspace/docs/agents/delegation.md`.
- **Ask for concise outputs.** Conclusions and file paths, not dumps.

## Git flow

- Before creating a branch or worktree for a ticket, run the pre-flight acceptance check against the integration branch (see `../workspace/docs/agents/issue-tracker.md`). If every acceptance criterion is already satisfied, close the ticket with commands/evidence and skip the branch and merger; treat a verified no-op as completed, not blocked.
- Never commit to or push `main` directly; local hooks block it. Work on a feature branch and open a pull request.
- Never merge a pull request or enable auto-merge unless the user explicitly tells you to merge it. Opening the PR ends the task: report its URL and stop. This applies however small the change.
- Merge only when the user asks for that specific merge.

## Domain and decisions

Read `GLOSSARY.md` before naming domain concepts and `docs/adr/` before changing architecture or stack.

## Live desktop handoff

Never take over the user's live desktop without explicit handoff. Before any live GUI test on the user's display that moves or clicks the pointer, types, launches helper apps or extra windows, steals focus, or takes screenshots, ask the user for permission, state the commands and actions you will run, and wait for an explicit go-ahead. Until then, run only headless work: builds, typecheck, lint, unit tests, and static checks.

`DISPLAY=:0 npm run smoke` drives real X11 input through `scripts/x11-input.py` (XTest): it moves and clicks the real pointer and opens **Widget** and test windows on the live desktop, so it requires explicit handoff. Do not assume `DISPLAY=:0` is yours to use, and do not treat synthetic/CDP-only checks as proof of hit-testing. Isolated-display testing (Xvfb/nested display) is only an optional future spike, out of scope here, and not a current substitute for live verification.

## UI verification

Window or input changes require real-input evidence before the PR opens, once the user has explicitly handed over the desktop: run `npm run smoke` on a real display (for example `DISPLAY=:0 npm run smoke`), not synthetic/CDP input alone, and walk install/launch → click → quit → relaunch, including tray/menu Quit and removal when touched. Put commands/results, a screenshot or GIF for visible UI, and known platform limits in the PR using `.github/PULL_REQUEST_TEMPLATE.md`. Briefs and reviews cover every user journey from the spec, including exit/removal, and must restate the ask-first handoff rule; treat synthetic-only checks as insufficient proof of hit-testing. If the user has not handed over the desktop, do not run live checks: ask for handoff and record the missing live verification as a known limit rather than claiming it passed. See `docs/agents/verification.md`.

## Code comments

- Default to self-explanatory code: convey intent through names, types, and structure, not narration.
- Reserve comments for genuinely non-obvious constraints (platform, X11, Electron, or security), as at most one-line notes.
- Reviewers must flag narrative, code-restating, or compensating comments as findings.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `nicho1991/desktop-timer` and are managed with the `gh` CLI. See `../workspace/docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `../workspace/docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `../workspace/docs/agents/domain.md`.

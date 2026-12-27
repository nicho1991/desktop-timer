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
- **Bound parent diagnostics.** Cap direct diagnostic reads in the parent and require compressed decision briefs from scouts; do not read raw dumps into the parent context. See `../docs/agents/delegation.md`.
- **Ask for concise outputs.** Conclusions and file paths, not dumps.

## Git flow

- Before creating a branch or worktree for a ticket, run the pre-flight acceptance check against the integration branch (see `../docs/agents/issue-tracker.md`). If every acceptance criterion is already satisfied, close the ticket with commands/evidence and skip the branch and merger; treat a verified no-op as completed, not blocked.
- Never commit to or push `main` directly; local hooks block it. Work on a feature branch and open a pull request.
- Never merge a pull request or enable auto-merge unless the user explicitly tells you to merge it. Opening the PR ends the task: report its URL and stop. This applies however small the change.
- Merge only when the user asks for that specific merge.

## Domain and decisions

Read `GLOSSARY.md` before naming domain concepts and `docs/adr/` before changing architecture or stack.

## Live desktop handoff and KDE Sandbox testing

Live GUI, input-injection, and install checks use the KDE Sandbox by default (`../pocockpit/tools/kde-sandbox/kde-harness`). Shared rules: `../docs/agents/live-desktop-testing.md` and `../pocockpit/docs/agents/kde-sandbox.md`. The Sandbox provides a Nested Desktop, so the host desktop, host config, and host input devices are never touched; it replaces the earlier Xvfb/nested-display restrictions for live checks. The toolset ships a generic clean Fedora 43 KDE desktop proof (`../pocockpit/tools/kde-sandbox/proofs/kde-desktop.py`) that launches no app; drive Desktop Timer journeys through the harness.

Host desktop is fallback only: for host-specific or OS-level claims the Sandbox cannot prove, or when the Sandbox cannot run (missing rootless Podman or `/dev/dri/renderD128`). It still requires explicit user handoff and the host safety rules in `../docs/agents/live-desktop-testing.md`: before any live GUI test on the user's display that moves or clicks the pointer, types, launches helper apps or extra windows, steals focus, or takes screenshots, ask the user for permission, state the commands and actions you will run, and wait for an explicit go-ahead. Until then, run only headless work: builds, typecheck, lint, unit tests, and static checks.

`DISPLAY=:0 npm run smoke` drives real X11 input through `scripts/x11-input.py` (XTest): it moves and clicks the real pointer and opens **Widget** and test windows on the live desktop, so it is a host-desktop fallback check only after explicit handoff. Do not assume `DISPLAY=:0` is yours to use; do not assume it works unchanged in the Sandbox; use Sandbox/harness proof where applicable. Do not treat synthetic/CDP-only checks as proof of hit-testing.

## UI verification

Window or input changes require real-input proof before the PR opens per `../docs/agents/proof-and-review.md`, using the KDE Sandbox by default. Walk install/launch → click → quit → relaunch, including tray/menu Quit and removal when touched, and show real interaction/state (for example the Running Capsule with elapsed time plus panel/tray where relevant), not synthetic/CDP input alone. Put exact commands/results, a screenshot or GIF showing the real interaction and environment, any manifest/transcript/limits, and known platform limits in the PR using `.github/PULL_REQUEST_TEMPLATE.md`. Weak proof (idle state, text-file wall, marker-dominated frame, or missing desktop chrome) blocks the PR; do not claim live verification without real proof. Briefs and reviews cover every user journey from the spec, including exit/removal, and must restate the ask-first handoff rule for host-desktop fallback; treat synthetic-only checks as insufficient proof of hit-testing. If live verification cannot run (Sandbox unavailable and no host handoff), record the missing live verification as a known limit rather than claiming it passed. See `docs/agents/verification.md`.

## Code comments

- Default to self-explanatory code: convey intent through names, types, and structure, not narration.
- Reserve comments for genuinely non-obvious constraints (platform, X11, Electron, or security), as at most one-line notes.
- Reviewers must flag narrative, code-restating, or compensating comments as findings.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `nicho1991/desktop-timer` and are managed with the `gh` CLI. See `../docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `../docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `../docs/agents/domain.md`.

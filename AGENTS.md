# Agent Instructions

The parent context is kept deliberately small. The parent routes, decides, and integrates; subagents do the reading, prototyping, implementation, and review.

## Delegation

- **Delegate substantive work to subagents.** Research, prototypes and visual explorations, codebase reading, implementation, and review all run in subagents (`scout`, `planner`, `implementer`, `spec-reviewer`, `standards-reviewer`). Prototypes run in a child so the parent stays free while they are built.
- **Keep the parent tiny.** The parent does not read whole files or trees; get compressed findings with file paths and line ranges from a `scout`.
- **Keep exploratory work out of the parent.** Electron/browser probes, screenshots, test loops, and log chasing happen in a subagent; the parent receives the outcome.
- **One writer per working tree.** Run `implementer` one at a time; parallelize read-only agents freely.
- **Write self-contained briefs.** Children start cold: goal, cwd, constraints, acceptance criteria, validation, and desired output.
- **Ask for concise outputs.** Conclusions and file paths, not dumps.

## Domain and decisions

Read `GLOSSARY.md` before naming domain concepts and `docs/adr/` before changing architecture or stack.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `nicho1991/desktop-timer` and are managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

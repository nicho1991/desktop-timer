# Delegation

How the parent dispatches subagents and how children time-box, checkpoint, and hand back work.

## Briefs

- **Time-box every run.** Give a concrete budget, normally ~20 minutes, and require the child to finish and report before 30 minutes. Never leave a brief open-ended.
- **Split large work before dispatch.** Divide tickets and review-fix batches into slices that fit the time box; run one writer at a time.
- **Require a checkpoint.** Name the branch and where to commit WIP or write a concise status file (paths, findings, next step) before the time box expires.
- **Keep briefs self-contained.** Goal, cwd, constraints, acceptance criteria, validation, and desired concise output.

## While running

- **Checkpoint before timeout.** With the budget nearly spent, commit WIP or write a concise status file recording what passed, what remains, and exact file paths, then report. Do not let a timeout strand unrecorded work.
- **Stop at green.** Finish as soon as the acceptance criteria and validation are green; report and return instead of looking for unrelated improvements.
- **Avoid open-ended probing.** Stop reading, searching, and test loops once the brief's question is answered; report open questions instead of chasing them.
- **Stay within the brief.** Do not take on adjacent tickets or refactors during a time-boxed run.

## On timeout

1. **Inspect before retry.** Read the child's final report and inspect uncommitted changes (`git status`, `git diff`, any status file) before dispatching a retry.
2. **Never discard partial work.** Keep the partial changes: the retry continues from the WIP commit or status file, not from a clean tree.
3. **Name one recovery owner.** Assign responsibility for finishing or integrating the partial work (the parent for integration, or one recovery child for remaining criteria), with the remaining acceptance criteria in its brief.

## Parent context discipline

- **Cap direct diagnostic reads.** Prefer one compressed brief from a `scout` or child over reading whole files, logs, or trees in the parent. Raw diagnostics over about a screen belong in the child.
- **Require compressed briefs.** Scouts report decisions, file paths with line ranges, and open risks, not dumps, so parent context stays within budget without repeated compaction.
- **Record the outcome.** Note the decision, evidence, and recovery owner for every timed-out run in the ticket or PR.

---
name: commit-changes
description: Split uncommitted git changes into logical commits, update doc/roadmap.md if the changes complete or advance a roadmap item, then commit everything (after user confirmation) using this repo's commit-message style. Use when the user wants to commit work in slayer-king, not just plan the split.
---

Run `git status --short` and `git diff HEAD` (fall back to `git diff` if HEAD doesn't exist) to see the full picture of uncommitted changes.

## 1. Plan the commits

1. Group files into logical commits by feature area, component, or type of change. Each group should represent one cohesive, buildable unit of work.
2. Propose a commit order (dependencies first — e.g. `shared` package changes before `server`/`client` changes that consume them).
3. For each commit, write a message following this repo's actual convention (see `git log --oneline` for more examples):
   - Single line, lowercase, no trailing period.
   - Optional `area: ` prefix where `area` is a short lowercase tag for the affected part — package/scene/system name (`client:`, `server:`, `shared:`, `lobby:`, `roadmap:`, `tooling:`, `docs:`) — or the PR/stage label (`stage 4:`, `PR3:`). Omit the prefix entirely when the change doesn't map cleanly to one area; plenty of commits are just a bare imperative summary.
   - Start with an imperative or descriptive verb: `add`, `fix`, `remove`, `rename`, `update`, `move`, `make`, `regenerate`, `switch`, `revert`.
   - No conventional-commit types (`feat:`, `chore:`) — this repo dropped those after the first couple of commits.
   - No ticket/task numbers — this repo doesn't use an issue tracker in commit messages.
   - No `Co-Authored-By` trailer.
   - Keep it short; if a commit genuinely needs more detail, a few `-` bullet lines under the subject are fine (see `9d35480`), but most commits are one line.

## 2. Check the roadmap

Read `doc/roadmap.md`. Compare the diff against its unchecked (`[ ]`) items and in-progress stages.

- If the changes clearly complete or advance one or more roadmap items, edit `doc/roadmap.md` to check them off (`[x]`), following the existing style — see commits `27a69e7` and `9d2ea31` for precedent (checkbox flips, stage marked `✅`, short parenthetical notes for partial/deferred scope like `✅ (Soldier only — King postponed)`).
- This edit becomes its **own commit**, ordered last, with a `roadmap: ` message (e.g. `roadmap: mark Stage N complete`).
- If nothing in the diff clearly maps to a roadmap item, skip this step entirely — do not force an edit or invent progress.
- Never mark something complete based on guesswork; if it's ambiguous whether an item is actually done, leave it unchecked and mention the ambiguity when presenting the plan.

## 3. Present the plan and get confirmation

`AGENTS.md` requires explicit user confirmation before any commit. Present the full plan before touching git:

**1. commit message here**
- `path/to/file.ts`
- `path/to/other.vue`

**2. next commit message**
- `path/to/another.ts`

**3. roadmap: mark Stage N complete** *(only if step 2 applies)*
- `doc/roadmap.md` — show the actual checkbox/text diff being proposed, not just the filename

Note any files that seem unrelated to the others or that you're unsure how to group — ask the user about those. Then explicitly ask the user to confirm before committing anything. Do not proceed on an ambiguous or implied "ok" if the user was actually asking a question — wait for a clear go-ahead.

## 4. Commit

Only after explicit confirmation:

1. If a roadmap edit was planned, apply it to `doc/roadmap.md` now (via Edit), before staging.
2. For each commit group, in the agreed order:
   - `git add <specific paths>` — never `-A` or `.`.
   - `git commit -m "$(cat <<'EOF' ... EOF)"` with the agreed message.
3. Never `git push`. Never use `--no-verify`, `--amend`, or `-c commit.gpgsign=false`.
4. After the last commit, run `git log --oneline -n <number of commits made>` and `git status --short` to confirm a clean tree, and show the result to the user.

If a commit's pre-commit hook fails, fix the underlying issue, re-stage, and create a new commit — do not amend and do not skip hooks.

---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create:** `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read:** `gh issue view <n> --json number,title,body,labels,comments`.
- **List:** `gh issue list --state open --json number,title,body,labels,comments`. Add `--label` filters as needed.
- **Sub-issue:** pass `--parent <parent>` at creation or run `gh issue edit <parent> --add-sub-issue <child>` (gh 2.94+). On older versions use the sub-issues API with the child database id, or put `Part of #<parent>` at the top of the child body.
- **Blocking:** run `gh issue create --blocked-by <n>,<n>` or `gh issue edit <child> --add-blocked-by <blocker>` (gh 2.94+). On older versions use the dependencies API with the blocker database id. Where dependencies are unavailable, put a `Blocked by` line at the top of the child body. The ticket is unblocked when every listed blocker closes.
- **Count open blockers:** `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by`. `gh issue view --json blockedBy` also lists closed blockers. Filter with `--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`.
- **Comment:** `gh issue comment <n> --body "..."`.
- **Labels:** `gh issue edit <n> --add-label "..."` and `--remove-label "..."`.
- **Close:** comment the reason, then run `gh issue close <n>`.

Infer the repo from `git remote -v`. `gh` does this inside a clone. File issues only into the own repo. Never file into `mattpocock/skills` unless the user owns it. In a fork, `gh` can default to the upstream parent. Before the first `gh issue create` in a session, run `gh repo view --json nameWithOwner`. Confirm the target with the user if it is not their repo.

## Triage labels

Use these label strings when a skill refers to a triage role.

| Label | Meaning |
| --- | --- |
| `needs-triage` | Maintainer needs to evaluate this issue |
| `needs-info` | Waiting on reporter for more information |
| `ready-for-agent` | Fully specified, ready for an AFK agent |
| `ready-for-human` | Needs human implementation |
| `wontfix` | Will not be actioned |

## Pull requests as a triage surface

**PRs as a request surface: no.** Set this flag to `yes` to treat external PRs as requests. The triage skill reads the flag.

When the flag is `yes`, PRs use the same labels and states as issues and `gh pr` replaces `gh issue`.

- **Read:** `gh pr view <n>`, then `gh pr view <n> --comments` for comments. Off a TTY, `--comments` prints only comments. Use `gh pr diff <n>` for the diff.
- **List external PRs for triage:** `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open'`. Exclude rows where the author lacks an OWNER, MEMBER or COLLABORATOR role. Keep number, title, author, author role and labels.
- **Comment, label or close:** `gh pr comment`, `gh pr edit --add-label` or `--remove-label`, and `gh pr close`.

GitHub shares one number space across issues and PRs. A bare `#42` may be either type. Try `gh pr view 42`, then `gh issue view 42`.

## Skill phrases

When a skill says "publish to the issue tracker", create a GitHub issue. When it says "fetch the relevant ticket", read an issue as above.

## Wayfinding operations

These operations serve `/wayfinder`. The **map** is one issue. **Child** issues act as tickets.

- **Map:** create one issue with the label `wayfinder:map`. The body carries Notes, Decisions-so-far and Fog.
- **Child ticket:** link it to the map as a sub-issue, or add it to a task list in the map body. Put `Part of #<map>` at the top of the child body. Use labels `wayfinder:<type>` where type is `research`, `prototype`, `grilling` or `task`. Assign the claimed ticket to the driving dev.
- **Frontier query:** list open child issues of the map from its sub-issues or task list. Drop any child with an open blocker or an assignee. Check the `Blocked by` line for an open issue too. The first child in map order wins.
- **Claim:** `gh issue edit <n> --add-assignee @me`. This is the first write of the session.
- **Resolve:** comment the answer, close the issue, then append a context pointer (gist plus link) to Decisions-so-far on the map.

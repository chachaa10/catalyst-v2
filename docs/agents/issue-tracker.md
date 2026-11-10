# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

### Create an issue

Run `gh issue create --title "..." --body "..."`. Use a heredoc for bodies with more than one line.

### Read an issue

Run `gh issue view <number> --json number,title,body,labels,comments`.

### List issues

Run `gh issue list` with `--label` and `--state` filters. Request JSON fields for number, title, body, labels, and comments.

```sh
gh issue list --state open --json number,title,body,labels,comments
```

### Make an issue a sub-issue of a parent

Pass `--parent <parent>` at creation. Or link later with `gh issue edit <parent> --add-sub-issue <child>`. This form needs `gh` 2.94 or later.

On older versions, call the sub-issues API with the child database id. Without sub-issues, put `Part of #<parent>` at the top of the child body.

### Blocking

GitHub native issue dependencies are the canonical visible form. Add an edge at creation with `--blocked-by <n>,<n>`. Or link later with `gh issue edit <child> --add-blocked-by <blocker>`.

These forms need `gh` 2.94 or later. On older versions, call the dependencies API with the blocker database id. The database id differs from the `#number` and from the `node_id`.

Where dependencies are not available, put a `Blocked by` line at the top of the child body. The line lists each blocker number. A ticket is unblocked when every blocker is closed.

### Count open blockers

This command shows open blockers only. Zero means the ticket can start.

```sh
gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by
```

Note that `gh issue view` with `--json blockedBy` also lists closed blockers. Filter closed blockers out with this filter.

```sh
--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'
```

### Comment on an issue

Run `gh issue comment <number> --body "..."`.

### Apply or remove labels

Run `gh issue edit <number> --add-label "..."`. Remove with `--remove-label "..."`.

### Close

First post the reason with `gh issue comment <number> --body "..."`. Then run `gh issue close <number>`.

Infer the repo from `git remote -v`. `gh` does this automatically inside a clone.

File issues only into the own repo. Never file into `mattpocock/skills` unless the user owns it. In a fork, `gh` can default to the upstream parent.

Before the first `gh issue create` in a session, check the target. Use `gh repo view --json nameWithOwner` for the check. Confirm the target with the user if it is not their repo.

## Pull requests as a triage surface

**PRs as a request surface: no.** To treat external PRs as requests, set this flag to `yes`. The triage skill reads this flag.

When the flag is `yes`, PRs use the same labels and states as issues. Use the `gh pr` equivalents.

### Read a PR

Run `gh pr view <number>`. Then run `gh pr view <number> --comments` for comments. Off a TTY, `--comments` prints only comments, not the body.

Run `gh pr diff <number>` for the diff.

### List external PRs for triage

List open pulls through the API with pagination. Exclude rows where the author lacks an OWNER, MEMBER, or COLLABORATOR role. Keep number, title, author, author role, and labels.

```sh
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open'
```

### Comment, label, or close

Use `gh pr comment` for comments. Use `gh pr edit` with `--add-label` or `--remove-label`. Use `gh pr close` to close.

GitHub shares one number space across issues and PRs. A bare `#42` may be either type. First try `gh pr view 42`. Fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

These operations serve `/wayfinder`. The **map** is a single issue. **Child** issues act as tickets.

### Map

Create a single issue with the label `wayfinder:map`. The body carries Notes, Decisions-so-far, and Fog.

### Child ticket

Link the child to the map as a GitHub sub-issue. See **Make an issue a sub-issue of a parent**. Where sub-issues are not enabled, add the child to a task list in the map body.

Put `Part of #<map>` at the top of the child body. Use labels of the form `wayfinder:<type>`. Valid types are `research`, `prototype`, `grilling`, and `task`. Once claimed, assign the ticket to the driving dev.

### Blocking

See **Blocking** under Conventions.

### Frontier query

List open child issues of the map. Scope the list to sub-issues of the map or entries in the task list. Use `gh issue list --state open` for this step.

Drop any child with an open blocker or an assignee. See **Count open blockers** for the blocker check. Also check the `Blocked by` line for an open issue. First child in map order wins.

### Claim

Assign the ticket to self with `gh issue edit <n> --add-assignee @me`. This is the first write of the session.

### Resolve

Post the answer with `gh issue comment <n> --body "<answer>"`. Then close with `gh issue close <n>`.

Then append a context pointer to Decisions-so-far on the map. The pointer holds a gist plus a link.

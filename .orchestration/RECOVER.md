# Orchestration recovery

## Services

All orchestration services run as `systemd --user` transients with `Restart=always`, independent of the agent chat session and with linger enabled.

| Unit | Service | Port |
| --- | --- | --- |
| `catalyst-orch-dashboard.service` | Orchestration dashboard | 4317 |
| `catalyst-orch-storage.service` | Storage stub | 9000 |
| `catalyst-orch-m1-dev.service` | Recruitment dev server | 5191 |
| `catalyst-orch-m2-dev.service` | Placement dev server | 5192 |
| `catalyst-orch-m3-dev.service` | Work & Account dev server | 5193 |
| `catalyst-orch-supervisor.service` | 30-second supervisor | log |

Commands:

```sh
bun scripts/orch/services.ts status
bun scripts/orch/services.ts up
bun scripts/orch/services.ts restart
bun scripts/orch/services.ts down
```

Logs:

- `.orchestration/logs/unit-*.log` - per-service output
- `.orchestration/supervision.log` - supervisor samples, warnings, alerts

URLs:

- Local dashboard: http://localhost:4317/
- Tailnet dashboard: https://t3.tailcb7bdd.ts.net:4317/

Databases (Docker containers survive session end):

- m1 Recruitment: `postgresql://postgres:postgres@127.0.0.1:5433/neondb`
- m2 Placement: `postgresql://postgres:postgres@127.0.0.1:5434/neondb`
- m3 Work & Account: `postgresql://postgres:postgres@127.0.0.1:5435/neondb`

## After a chat session stops

Services keep running. Manager and worker subagents stop with the chat session; their worktree changes, transcripts, and event log are preserved.

1. Run `bun scripts/orch/services.ts status` and `bun scripts/orch/services.ts up`. Trigger the first compile of each office app with `/login` once; cold compile can take up to 20 seconds.
2. Check `.orchestration/events.jsonl` and `git -C /home/chalex/projects/wt-student-<office> status --porcelain`.
3. Resume each manager with the Agent tool using its saved `resume` id:
   - m1 Recruitment: `665681dd-2659-4ea`
   - m2 Placement: `96a8b443-d8de-438`
   - m3 Work & Account: `33fedb72-9c9e-454`
4. Tell each manager the session stopped, old nested workers are gone, its worktree is intact, services are live, and it must spawn fresh workers (at least 2 concurrent, background) and fresh reviewers. Use `/home/chalex/projects/refactor-nuclear-refactor-catalyst/.pi/agent` conventions from `~/.pi/agent/HANDOFF_TEMPLATE.md`.

Worktrees:

- m1: `/home/chalex/projects/wt-student-recruitment` (branch `student/recruitment`)
- m2: `/home/chalex/projects/wt-student-placement` (branch `student/placement`)
- m3: `/home/chalex/projects/wt-student-work-account` (branch `student/work-account`)

## Reboot

The units are transient. After a reboot run `bun scripts/orch/services.ts up`. Persistent user unit files can be installed if auto-start on boot is required.

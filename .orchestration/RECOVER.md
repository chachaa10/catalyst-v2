# Orchestration recovery

## Services

All orchestration services run as `systemd --user` transients with `Restart=always`, independent of the agent chat session and with linger enabled.

| Unit | Service | Port |
| --- | --- | --- |
| `catalyst-orch-dashboard.service` | Orchestration dashboard | 4317 |
| `catalyst-orch-storage.service` | Storage stub | 9000 |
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
- `.orchestration/supervision.log` - supervisor samples, warnings and alerts

URLs:

- Local dashboard: http://localhost:4317/
- Tailnet dashboard: https://t3.tailcb7bdd.ts.net:4317/

Main integration database: `postgresql://postgres:postgres@127.0.0.1:5432/neondb`.

## After a chat session stops

Services keep running. Manager and worker subagents stop with the chat session. Their worktree changes, transcripts and event log remain.

1. Run `bun scripts/orch/services.ts status` and `bun scripts/orch/services.ts up`.
2. Check `.orchestration/events.jsonl` and the workspace branch.

## Reboot

The units are transient. After a reboot, run `bun scripts/orch/services.ts up`. Persistent user unit files can auto-start on boot if needed.

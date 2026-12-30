# Synthetic rollback and recovery

30 December 2026 · [Issue 185](https://github.com/chachaa10/catalyst-v2/issues/185) · Operator and evidence owner for this run: Codex. Production service owner and sign-off remain open.

The application and migration candidate was `0f1d78db697190800766e7d0a9a6b231aeb55aa2`. The follow-up adds the [rehearsal](../../apps/web/test/integration/recovery-rehearsal.integration.test.ts) and evidence only. Repeat both commands after any candidate change and record the new revision before release.

## Repeat locally

Use a prepared worktree with local PostgreSQL, database creation rights and matching psql, pg_dump and pg_restore binaries. Use synthetic data only. The opt-in test creates two random test databases and a temporary directory under packages/db. It removes them during teardown. The dump and file copy are temporary plaintext fixtures.

```sh
bun run check:worker-size:prod
REHEARSE_RECOVERY=1 bunx vp test --project integration recovery-rehearsal.integration.test.ts --testTimeout=120000 --reporter=verbose
```

## Observations

- The uncached application build and Wrangler dry run passed. Worker upload measured 19.45 MiB against a 64 MiB limit. There were 394 static assets. The largest was 3.28 MiB.
- PostgreSQL 18.7 accepted 61 migrations. A temporary extra migration committed a marker table before dividing by zero. Prisma returned P3018 and left one unfinished migration. The private object was missing.
- A fresh database restored from the pre-failure custom dump had no marker table. The object remained missing until restored separately. The original migration chain reported no pending migrations.
- Before and after counts matched for one institution, three users, one private file and 61 completed migrations. The restored proof.txt matched its stored byte count and SHA-256 `2e912e8656418c65f0f58f5d876dd8de6d6899843078e92b3be10c5582d825f1`. Application authorization returned allow for its owner and not_found for the other student.

The final run took 5.951 seconds from recovery start through authorization. Database creation and restore took 3.911 seconds. Reconciliation and the object copy took 43 ms. The rest covered migration status and application checks. The full test took 22.358 seconds including setup and failure injection.

## Operator procedure and open checks

1. Freeze writes and scheduled jobs. Record the deployed Worker revision, migration history, database snapshot, independent dump and corresponding object manifest. Keep the failed environment for diagnosis.
2. Follow [ADR 0001](../adr/0001-incremental-schema-sync.md#rollback). If new writes must survive, stop and plan a forward fix. Otherwise restore into a clean database and separate object namespace. Never edit migration history.
3. Check row counts, keys, sizes and checksums. Point the previous compatible Worker at the restored stores. Verify migration status, allowed and denied downloads and queued work before switching traffic and resuming writes.
4. Record recovery time and data loss. This local run used filesystem objects and the application authorization service. Hosted Worker rollback, Neon and object storage recovery, live downloads, encryption, daily schedules, retention, monitoring timestamps and monthly drills remain unverified. The small sample cannot establish the [OPS-02 and OPS-03](../requirements/Catalyst-Non-Functional-Requirements-v2.md) production targets of four hours to recover and at most 24 hours of data loss.

## Hosted database check on 30 December 2026

Codex inspected the Catalyst Neon project at repository revision `f6697b4e`. The project reported 21,600 seconds (six hours) of restore history. Neon listed no snapshots. The production branch returned an empty backup schedule. This inspection does not rule out independent backups outside Neon.

**Passed at 04:25:14 UTC.** Neon restored the row at log position `0/2226C000` on the recovery branch. Creating the target, restoring and reading the expected value took 21.678 seconds. The source remained empty. Cleanup left only production and development. No production records were read or changed.

### Reproduce the isolated recovery check

1. Create a temporary schema-only branch from development. Leave expiry unset because Neon rejects child branches on expiring parents. Wait for Neon to finish applying the schema. Connect only to the temporary branch.
2. In `neondb`, create a probe table and commit one synthetic row with key 185 and value `synthetic`. Record `pg_current_wal_flush_lsn()` after commit.
3. Delete the row and confirm the table is empty. Create a second temporary branch from this empty state. Restore the second branch with `neon branches restore <target> <source>@<lsn> --project-id <project>`.
4. Read key 185 from the restored branch and check the source still has zero rows. Remove the target and then the source. Confirm both are gone.

This drill measures recovery of one committed row. It cannot establish application recovery time or daily backup coverage. Before relying on daily backups, verify a completed encrypted backup, its retention and an independent restore. Test the corresponding private objects and Worker rollback separately.

## Daily snapshots and remote R2 drill

On 30 December 2026 Neon rejected native scheduling for this project. Codex created production snapshot `catalyst-daily-20261230` at 04:26:57 UTC with 30-day expiry. Neon reports a recovery timestamp of 28 December at 02:56:38 UTC. Confirm source freshness before claiming the 24-hour objective.

Recovery work was deferred on 30 December 2026. The operator disabled the timer before its first automatic run and retained the existing snapshot with its original expiry. The following configuration is inactive.

The operator machine was configured to run the user timer `catalyst-neon-daily.timer` at 02:00 Asia/Manila with catch-up after downtime. It uses the signed-in Neon CLI and a 30-day expiry. A manual service run detected the existing snapshot and skipped duplication. Check `systemctl --user list-timers catalyst-neon-daily.timer`, `journalctl --user -u catalyst-neon-daily.service` and the Neon snapshot list after the next run. This depends on machine availability, CLI access and snapshot quota. The timer lives outside the checkout. Native scheduling remains empty.

Codex uploaded a unique 55-byte synthetic text object to the remote application bucket, downloaded a temporary backup, deleted the object and confirmed a missing key. Restoring from that copy produced SHA-256 `8bdc4352a5f646c68a61f0a80836ca16908609f423c65a89afeb256142b76e66`, matching the original. A second delete and read confirmed cleanup. The full drill took 14.855 seconds. No existing file was changed.

Independent encrypted daily database and file backups, coordinated manifests, snapshot restore and Worker rollback remain open. This test used a temporary local file copy only.

<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";
  import { z } from "zod";
  import { invalidateAll } from "$app/navigation";

  import {
    Banner,
    FileUpload,
    LiveRegion,
    StatusBadge
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    formatDate,
    formatDateRange,
    formatDuration,
    statusLabel,
    warTone
  } from "#lib/ojt/format.js";

  import WarEditor from "@/routes/(student)/student/war/war-editor.svelte";
  import type { PageProps } from "./$types";
  import type { DraftFailure } from "@/routes/(student)/student/war/draft-action.js";
  import { sendSignedAction } from "@/routes/(student)/student/war/signed-action-client.js";
  import { weekQueryKey } from "@/routes/(student)/student/war/week-data.js";

  let { data, form: actionForm }: PageProps = $props();

  const client = useQueryClient();
  const detail = $derived(data.detail);

  const history = $derived(
    detail.history.toSorted((left, right) => right.revision - left.revision)
  );

  const isFailure = (value: unknown): value is DraftFailure =>
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string";

  const warStatusSchema = z.enum([
    "draft",
    "hours_recorded",
    "in_review",
    "none",
    "returned",
  ]);

  const warToneFor = (status: string) => {
    const parsed = warStatusSchema.safeParse(status);

    return parsed.success ? warTone[parsed.data] : undefined;
  };

  const initialFailure = untrack(() =>
    isFailure(actionForm) ? actionForm : null
  );

  const initialNotice = untrack(() => {
    if (actionForm && "notice" in actionForm) {
      return String(actionForm.notice);
    }

    if (actionForm && "outcome" in actionForm) {
      return "The signed report is in review. The adviser checks it next.";
    }

    return "";
  });

  let notice = $state(initialNotice);
  let failure = $state<DraftFailure | null>(initialFailure);

  interface SignedValues {
    file: File | null;
  }

  const signedDefaults: SignedValues = { file: null };

  const signed = createForm(() => ({
    defaultValues: signedDefaults,
    onSubmit: async ({ value, formApi }) => {
      if (!value.file) {
        failure = { error: "The file is empty. Choose the signed report." };

        return;
      }

      const body = new FormData();
      body.set("file", value.file);
      body.set("assignment", data.scope.assignmentId);
      const result = await sendSignedAction(body);

      if (!result.ok) {
        const failed = result.failure;
        failure = isFailure(failed) ? failed : null;
        notice = "";

        return;
      }

      failure = null;
      notice = "The signed report is in review. The adviser checks it next.";
      formApi.reset({ file: null });
      await invalidateAll();
      void client.invalidateQueries({
        exact: true,
        queryKey: weekQueryKey(data.scope),
      });
    },
  }));
</script>

<svelte:head>
  <title>Week {detail.weekNumber} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    {...(detail.status === "draft" ? {} : { backHref: "/student/war" })}
    backLabel="Back to the weeks"
    description={`${formatDateRange(detail.weekStart, detail.weekEnd)} · ${detail.hostName}`}
    title={`Week ${detail.weekNumber}`}
    titleClass="text-2xl text-wallet-deep sm:text-3xl"
  >
    {#snippet actions()}
      <StatusBadge
        label={statusLabel(detail.status)}
        tone={warToneFor(detail.status) ?? "neutral"}
      />
    {/snippet}
  </StudentPageHeader>

  {#if notice}
    <LiveRegion message={notice} />
    <Banner description={notice} tone="success" />
  {/if}
  {#if failure}
    <Banner description={failure.error} tone="error" />
  {/if}

  {#if detail.status === "draft"}
    <Banner
      description="Print the draft, get the supervisor signature, then upload the signed copy. A saved draft does not add hours."
      tone="info"
    />

    <div class="flex flex-wrap gap-2">
      <Button href={`/student/war/${detail.id}/print`} size="lg" variant="outline">
        Review for print
      </Button>
    </div>

    <div class="w-full max-w-[40rem]">
      <WarEditor
        action="?/saveDraft"
        form={data.form}
        journalNotes={data.journal}
        scope={data.scope}
        showDelete
      />
    </div>
  {:else}
    <div class="grid items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
      <div class="grid gap-4">
        <section
          aria-labelledby="signed-report-heading"
          class="rounded-2xl bg-card p-5 sm:p-6"
        >
          <h2
            id="signed-report-heading"
            class="text-lg font-semibold text-wallet-deep"
          >
            The signed report
          </h2>
          <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
            The adviser records the hours on the signed copy. This page never edits the file.
          </p>

          <dl class="mt-4 grid gap-3 text-sm">
            <div class="flex flex-wrap items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Revision</dt>
              <dd class="font-semibold text-foreground">Revision {detail.revision}</dd>
            </div>
            {#if detail.submittedAt}
              <div class="flex flex-wrap items-baseline justify-between gap-4">
                <dt class="font-normal text-muted-foreground">Signed file sent</dt>
                <dd class="font-normal text-foreground">{formatDate(detail.submittedAt)}</dd>
              </div>
            {/if}
            {#if detail.status === "hours_recorded" && detail.totalMinutes !== null}
              <div class="flex flex-wrap items-baseline justify-between gap-4">
                <dt class="font-normal text-muted-foreground">Recorded hours</dt>
                <dd class="font-semibold tabular-nums text-foreground">
                  {formatDuration(detail.totalMinutes)}
                </dd>
              </div>
            {/if}
            <div class="flex flex-wrap items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Supervisor</dt>
              <dd class="font-normal text-foreground">
                {detail.supervisorName ?? "Not recorded"}
              </dd>
            </div>
            <div class="flex flex-wrap items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Department</dt>
              <dd class="font-normal text-foreground">{detail.department ?? "Not recorded"}</dd>
            </div>
          </dl>

          {#if detail.signedFile}
            <div class="mt-4">
              <Button href={detail.signedFile.href} size="lg" variant="outline">
                Download the signed report
              </Button>
            </div>
          {/if}
        </section>

        {#if detail.returnReason}
          <section
            aria-labelledby="return-reason-heading"
            class="rounded-2xl bg-card p-5 sm:p-6"
          >
            <h2
              id="return-reason-heading"
              class="text-base font-semibold text-danger-ink"
            >
              The adviser returned this week
            </h2>
            <p class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
              {detail.returnReason}
            </p>
          </section>
        {/if}
      </div>

      {#if history.length === 0}
        <section
          aria-labelledby="signed-revisions-heading"
          class="rounded-2xl bg-card p-5 sm:p-6"
        >
          <h2
            id="signed-revisions-heading"
            class="text-lg font-semibold text-wallet-deep"
          >
            Signed revisions
          </h2>
          <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
            A signed report shows here with its revision and the adviser decision.
            Print the draft for the supervisor signature, then upload the signed copy.
          </p>
        </section>
      {:else}
        <section
          aria-labelledby="history-heading"
          class="rounded-2xl bg-card p-5 sm:p-6"
        >
          <h2 id="history-heading" class="text-lg font-semibold text-wallet-deep">
            History
          </h2>
          <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
            A returned week does not count. The hours count once after the adviser records them.
          </p>

          <ol class="mt-2 divide-y divide-border">
            {#each history as entry (entry.id)}
              <li class="py-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-sm font-semibold text-foreground">
                    Revision {entry.revision}
                  </p>
                  <StatusBadge
                    label={statusLabel(entry.decision)}
                    tone={warToneFor(
                      entry.decision === "recorded"
                        ? "hours_recorded"
                        : entry.decision
                    ) ?? "neutral"}
                  />
                </div>
                <p class="mt-1 text-sm font-normal tabular-nums text-muted-foreground">
                  Sent {formatDate(entry.submittedAt)}
                  {#if entry.decidedAt}
                    · decided {formatDate(entry.decidedAt)}
                  {/if}
                </p>
                {#if entry.recordedMinutes !== null}
                  <p class="mt-1 text-sm font-semibold tabular-nums text-foreground">
                    {formatDuration(entry.recordedMinutes)} recorded
                  </p>
                {/if}
                {#if entry.returnReason}
                  <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
                    Reason: {entry.returnReason}
                  </p>
                {/if}
                {#if entry.signedFile}
                  <Button class="mt-2" href={entry.signedFile.href} size="lg" variant="ghost">
                    Download the file
                  </Button>
                {/if}
              </li>
            {/each}
          </ol>
        </section>
      {/if}
    </div>

    {#if detail.status === "returned"}
      <section
        aria-labelledby="corrected-week-heading"
        class="rounded-2xl bg-card p-5 sm:p-6"
      >
        <h2
          id="corrected-week-heading"
          class="text-lg font-semibold text-wallet-deep"
        >
          Send the corrected week
        </h2>
        <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
          A corrected total needs a new supervisor signature. Upload the new signed PDF.
        </p>

        <signed.Field name="file">
          {#snippet children(field)}
            <form
              action="?/uploadSigned"
              enctype="multipart/form-data"
              method="POST"
              class="mt-6 w-full max-w-[40rem] space-y-8"
              onsubmit={(event) => {
                event.preventDefault();
                if (!signed.state.isSubmitting) {
                  void signed.handleSubmit();
                }
              }}
            >
              <div class="flex min-h-44 w-full flex-col justify-start">
                <FileUpload
                  description="One PDF, up to 10 MB. The file must carry the supervisor signature."
                  id="corrected-file"
                  label="Corrected signed report"
                  name="file"
                  onSelect={(file) => field.handleChange(file)}
                />
              </div>
              <div class="flex justify-end">
                <Button disabled={signed.state.isSubmitting} size="lg" type="submit">
                  Submit the corrected week
                </Button>
              </div>
            </form>
          {/snippet}
        </signed.Field>
      </section>
    {:else if detail.status === "in_review"}
      <Banner
        description="No action is needed while the adviser checks the signed report. You can prepare the next week."
        tone="info"
      />
      <Button href="/student/war/new" size="lg">Create the next week</Button>
    {:else}
      <Banner
        description="These hours count once toward the program target. Add the next week when it is ready."
        tone="success"
      />
      <Button href="/student/war/new" size="lg">Create the next week</Button>
    {/if}
  {/if}
</div>

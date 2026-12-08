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
    PageHeader,
    StatusBadge
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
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
  <PageHeader
    description={`${formatDateRange(detail.weekStart, detail.weekEnd)} · ${detail.hostName}`}
    title={`Week ${detail.weekNumber}`}
  >
    {#snippet actions()}
      <StatusBadge
        label={statusLabel(detail.status)}
        tone={warToneFor(detail.status) ?? "neutral"}
      />
      <Button href="/student/war" size="lg" variant="outline">Back to the weeks</Button>
    {/snippet}
  </PageHeader>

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

    <WarEditor
      action="?/saveDraft"
      form={data.form}
      journalNotes={data.journal}
      scope={data.scope}
      showDelete
    />
  {:else}
    <div class="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">The signed report</CardTitle>
          <CardDescription>
            The adviser records the hours on the signed copy. This page never edits the file.
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          <div class="grid gap-2 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Status</span>
              <StatusBadge
                label={statusLabel(detail.status)}
                tone={warToneFor(detail.status) ?? "neutral"}
              />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Revision</span>
              <span class="font-medium text-foreground">Revision {detail.revision}</span>
            </div>
            {#if detail.submittedAt}
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-muted-foreground">Signed file sent</span>
                <span class="text-foreground">{formatDate(detail.submittedAt)}</span>
              </div>
            {/if}
            {#if detail.status === "hours_recorded" && detail.totalMinutes !== null}
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-muted-foreground">Recorded hours</span>
                <span class="font-semibold text-foreground">
                  {formatDuration(detail.totalMinutes)}
                </span>
              </div>
            {/if}
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Supervisor</span>
              <span class="text-foreground">
                {detail.supervisorName ?? "Not recorded"}
              </span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Department</span>
              <span class="text-foreground">{detail.department ?? "Not recorded"}</span>
            </div>
          </div>

          {#if detail.returnReason}
            <Banner
              description={detail.returnReason}
              title="The adviser returned this week"
              tone="error"
            />
          {/if}

          {#if detail.signedFile}
            <Button href={detail.signedFile.href} size="lg" variant="outline">
              Download the signed report
            </Button>
          {/if}
        </CardContent>
      </Card>

      {#if history.length === 0}
        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">Signed revisions</CardTitle>
            <CardDescription>
              A signed report shows here with its revision and the adviser decision.
              Print the draft for the supervisor signature, then upload the signed copy.
            </CardDescription>
          </CardHeader>
        </Card>
      {:else}
        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">History</CardTitle>
            <CardDescription>
              A returned week does not count. The hours count once after the adviser records them.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol class="grid gap-3">
              {#each history as entry (entry.id)}
                <li class="rounded-lg border border-border bg-card p-3">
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
                  <p class="mt-1 text-[13px] text-muted-foreground">
                    Sent {formatDate(entry.submittedAt)}
                    {#if entry.decidedAt}
                      · decided {formatDate(entry.decidedAt)}
                    {/if}
                  </p>
                  {#if entry.recordedMinutes !== null}
                    <p class="text-[13px] font-medium text-foreground">
                      {formatDuration(entry.recordedMinutes)} recorded
                    </p>
                  {/if}
                  {#if entry.returnReason}
                    <p class="text-[13px] leading-5 text-foreground">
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
          </CardContent>
        </Card>
      {/if}
    </div>

    {#if detail.status === "returned"}
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Send the corrected week</CardTitle>
          <CardDescription>
            A corrected total needs a new supervisor signature. Upload the new signed PDF.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <signed.Field name="file">
            {#snippet children(field)}
              <form
                action="?/uploadSigned"
                enctype="multipart/form-data"
                method="POST"
                class="grid gap-4"
                onsubmit={(event) => {
                  event.preventDefault();
                  if (!signed.state.isSubmitting) {
                    void signed.handleSubmit();
                  }
                }}
              >
                <FileUpload
                  description="One PDF, up to 10 MB. The file must carry the supervisor signature."
                  id="corrected-file"
                  label="Corrected signed report"
                  name="file"
                  onSelect={(file) => field.handleChange(file)}
                />
                <div class="flex justify-end">
                  <Button disabled={signed.state.isSubmitting} size="lg" type="submit">
                    Submit the corrected week
                  </Button>
                </div>
              </form>
            {/snippet}
          </signed.Field>
        </CardContent>
      </Card>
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

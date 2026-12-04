<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod";
  import { useQueryClient } from "@tanstack/svelte-query";

  import {
    Banner,
    ConfirmDialog,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import {
    checkClearanceDecision,
    clearanceDecisionEffect,
  } from "#lib/ojt/clearance-decision.js";
  import {
    clearanceTone,
    formatDate,
    statusLabel,
  } from "#lib/ojt/format.js";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";

  import { clearanceDecisionSchema } from "@/routes/(adviser)/adviser/adviser-schemas.js";
  import { emptyQueuePayload } from "@/routes/(adviser)/adviser/reviews/queue.js";
  import {
    reviewQueueOptions,
    writeReviewCase,
  } from "@/routes/(adviser)/adviser/reviews/review-query.js";

  import type { PageProps } from "./$types";

  interface DecisionResult {
    fieldErrors?: Record<string, string>;
    message?: string;
    notice?: string;
  }

  let { data, form }: PageProps = $props();

  const isDecisionResult = (value: unknown): value is DecisionResult => {
    if (typeof value !== "object" || value === null) {
      return false;
    }

    const fields = new Map(Object.entries(value));
    const message: unknown = fields.get("message");
    const notice: unknown = fields.get("notice");

    return (
      (message === undefined || typeof message === "string") &&
      (notice === undefined || typeof notice === "string")
    );
  };

  const result = $derived(isDecisionResult(form) ? form : null);

  const folderOf = (value: typeof data.folder) => {
    if (value === undefined || value === null) {
      throw new Error("The folder did not load.");
    }

    return value;
  };

  const folder = $derived(folderOf(data.folder));
  const submissions = $derived(folder.clearance.submissions);
  const latest = $derived(submissions.at(-1) ?? null);
  
  const waits = $derived(folder.state === "needs_review");

  const client = useQueryClient();
  const options = $derived(reviewQueueOptions(client, data.scope, emptyQueuePayload));

  const change = $derived.by(() => ({
    focusId: `review-folders-${folder.id}`,
    pendingLabel: "Saving the decision",
    removeOnSuccess: true,
  }));

  let clearOpen = $state(false);
  let clearApproved = $state(false);
  let failure = $state("");

  const write = async (values: Record<string, string>) => {
    const answer = await writeReviewCase(client, options, data.scope, {
      action: "decide",
      assignmentId: data.scope.assignmentId,
      change,
      values,
    });

    if (!answer.ok) {
      failure = answer.error;

      return false;
    }

    failure = "";

    return true;
  };

  const defaults = () => ({
    assignment: data.scope.assignmentId,
    decision: "cleared",
    endsAt: "",
    expectedRevision: String(folder.revision),
    reason: "",
    startsAt: "",
    supervisorName: "",
  });

  
  const clearanceStateSchema = z.enum([
    "cleared",
    "needs_review",
    "none",
    "returned",
  ]);

  const toneOfState = (state: string) => {
    const parsed = clearanceStateSchema.safeParse(state);

    return clearanceTone[parsed.success ? parsed.data : "none"];
  };

  const decisionSchema = z.enum(["cleared", "in_review", "returned"]);

  const copyTone = (decision: string) => {
    const parsed = decisionSchema.safeParse(decision);

    return clearanceTone[
      parsed.success && parsed.data === "returned" ? "returned" : "needs_review"
    ];
  };

  const clearForm = createForm(() => ({
    defaultValues: defaults(),
    onSubmit: async ({ value }) => {
      if (value.decision !== "cleared" || !clearApproved) {
        clearOpen = true;

        return;
      }

      clearApproved = false;
      await write(value);
    },
    onSubmitInvalid: () => {
      clearApproved = false;
    },
    validators: {
      onChange: clearanceDecisionSchema,
      onSubmit: clearanceDecisionSchema,
    },
  }));

  const clearValues = clearForm.useSelector((state) => state.values);

  const effect = $derived(
    clearanceDecisionEffect({
      companyName: folder.clearance.hostName,
      decision: "cleared",
      endsAt: clearValues.current.endsAt,
      startsAt: clearValues.current.startsAt,
      studentName: folder.studentName ?? "The student",
    })
  );

  const returnForm = createForm(() => ({
    defaultValues: { ...defaults(), decision: "returned" },
    onSubmit: async ({ value, formApi }) => {
      if (await write(value)) {
        formApi.reset({ ...defaults(), decision: "returned" });
      }
    },
    validators: {
      onChange: clearanceDecisionSchema,
      onSubmit: clearanceDecisionSchema,
    },
  }));

  const clearErrors = clearForm.useSelector((state) => state.fieldMeta);
  const returnErrors = returnForm.useSelector((state) => state.fieldMeta);
  const clearBusy = clearForm.useSelector((state) => state.isSubmitting);
  const returnBusy = returnForm.useSelector((state) => state.isSubmitting);

  const errorMessageSchema = z.object({ message: z.string().optional() }).loose();

  const fieldStateSchema = z
    .object({ errors: z.array(errorMessageSchema).optional() })
    .loose();

  const fieldMetaSchema = z.record(z.string(), fieldStateSchema);

  type FieldMeta = z.infer<typeof fieldMetaSchema>;

  const messagesOf = (meta: FieldMeta | null | undefined, field: string) => {
    const parsed = fieldMetaSchema.safeParse(meta ?? {});

    if (!parsed.success) {
      return [];
    }

    return (parsed.data[field]?.errors ?? [])
      .map((entry) => entry.message ?? "")
      .filter((message) => message.length > 0);
  };

  const clearError = (field: string) =>
    messagesOf(clearErrors.current, field)[0] ?? result?.fieldErrors?.[field] ?? "";

  const returnError = (field: string) =>
    messagesOf(returnErrors.current, field)[0] ?? result?.fieldErrors?.[field] ?? "";
</script>

<svelte:head>
  <title>Folder check · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${folder.studentName} · ${folder.programCode ?? "Program not recorded"} · ${folder.companyName}`}
    title="Initial folder check"
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(folder.state)} tone={toneOfState(folder.state)} />
      <Button href={data.back.href} variant="outline">{data.back.label}</Button>
    {/snippet}
  </PageHeader>

  {#if result?.message || failure}
    <Banner description={failure || result?.message || ""} tone="error" />
  {/if}
  {#if result?.notice}
    <Banner description={result.notice} tone="success" />
  {/if}

  <div class="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The folder</CardTitle>
        <CardDescription>
          Check the signed acceptance form and the sealed MOA and SCR. A portal copy does not replace the paper.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <dl class="grid gap-2 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Student</dt>
            <dd class="font-medium text-foreground">{folder.studentName}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Host</dt>
            <dd class="font-medium text-foreground">{folder.clearance.hostName}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Route</dt>
            <dd class="text-foreground">
              {folder.route === "portal" ? "Catalyst posting" : "Outside company"}
            </dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Revision</dt>
            <dd class="text-foreground">{folder.revision}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Sent</dt>
            <dd class="text-foreground">{formatDate(folder.submittedAt)}</dd>
          </div>
        </dl>

        {#if latest}
          <ul class="grid gap-2">
            {#each latest.evidence as evidence (evidence.kind)}
              <li class="rounded-lg border border-border bg-card p-3 text-sm">
                <p class="font-medium text-foreground">{statusLabel(evidence.kind)}</p>
                <p class="text-[13px] text-muted-foreground">
                  {evidence.file.fileName} · {Math.ceil(evidence.file.sizeBytes / 1024)} KB
                </p>
                <Button class="mt-2" href={evidence.file.href} size="sm" variant="ghost">
                  Download the file
                </Button>
              </li>
            {/each}
          </ul>
        {/if}

        {#if submissions.length > 1}
          <div class="grid gap-2 border-t border-border pt-4">
            <h2 class="text-sm font-semibold text-foreground">Earlier copies</h2>
            <ul class="grid gap-2">
              {#each submissions.slice(0, -1) as earlier (earlier.id)}
                <li class="rounded-lg border border-border bg-card p-3 text-sm">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="font-medium text-foreground">Revision {earlier.revision}</p>
                    <StatusBadge
                      label={statusLabel(earlier.decision)}
                      tone={copyTone(earlier.decision)}
                    />
                  </div>
                  <p class="text-[13px] text-muted-foreground">
                    Sent {formatManilaDateTime(earlier.submittedAt)}
                  </p>
                  {#if earlier.returnReason}
                    <p class="mt-1 text-[13px] text-foreground">{earlier.returnReason}</p>
                  {/if}
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The decision</CardTitle>
        <CardDescription>
          Clear the student only when the folder passes. Otherwise name the problem and return the full set.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-6">
        {#if folder.state === "cleared"}
          <Banner
            description="The folder is cleared. The student can record the OJT weeks."
            tone="success"
          />
        {:else if !waits}
          <Banner
            description="No copy waits for a check. The student sends the full corrected set before the next decision."
            tone="warning"
          />
          {#if latest?.returnReason}
            <Banner description={latest.returnReason} title="The reason the adviser sent" tone="error" />
          {/if}
        {:else}
          <form
            action="?/decide"
            class="grid gap-3"
            method="POST"
            novalidate
            onsubmit={(event) => {
              event.preventDefault();
              if (!clearBusy.current) {
                void clearForm.handleSubmit();
              }
            }}
          >
            <input name="decision" type="hidden" value="cleared" />
            <input name="assignment" type="hidden" value={data.scope.assignmentId} />
            <clearForm.Field name="expectedRevision">
              {#snippet children(field)}
                <input name={field.name} type="hidden" value={field.state.value} />
              {/snippet}
            </clearForm.Field>
            <p class="text-sm font-semibold text-foreground">
              Start of OJT
            </p>
            <div class="grid gap-3 sm:grid-cols-2">
              <clearForm.Field name="startsAt">
                {#snippet children(field)}
                  {@const error = clearError("startsAt")}
                  <Field.Field data-invalid={error ? true : undefined}>
                    <Field.Label for="clear-start">Start date</Field.Label>
                    <Input
                      aria-describedby={error ? "clear-start-error" : undefined}
                      aria-invalid={error ? "true" : undefined}
                      id="clear-start"
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      type="date"
                      value={field.state.value}
                    />
                    {#if error}
                      <Field.Error id="clear-start-error" errors={[{ message: error }]} />
                    {/if}
                  </Field.Field>
                {/snippet}
              </clearForm.Field>
              <clearForm.Field name="endsAt">
                {#snippet children(field)}
                  {@const error = clearError("endsAt")}
                  <Field.Field data-invalid={error ? true : undefined}>
                    <Field.Label for="clear-end">End date</Field.Label>
                    <Input
                      aria-describedby={error ? "clear-end-error" : undefined}
                      aria-invalid={error ? "true" : undefined}
                      id="clear-end"
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      type="date"
                      value={field.state.value}
                    />
                    {#if error}
                      <Field.Error id="clear-end-error" errors={[{ message: error }]} />
                    {/if}
                  </Field.Field>
                {/snippet}
              </clearForm.Field>
            </div>
            <clearForm.Field name="supervisorName">
              {#snippet children(field)}
                {@const error = clearError("supervisorName")}
                <Field.Field data-invalid={error ? true : undefined}>
                  <Field.Label for="clear-supervisor">Company supervisor</Field.Label>
                  <Input
                    aria-describedby={error ? "clear-supervisor-error" : undefined}
                    aria-invalid={error ? "true" : undefined}
                    id="clear-supervisor"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    placeholder="Maria Cruz"
                    value={field.state.value}
                  />
                  {#if error}
                    <Field.Error id="clear-supervisor-error" errors={[{ message: error }]} />
                  {:else}
                    <p class="text-[13px] text-muted-foreground">
                      The supervisor signs the weekly reports. That person needs no Catalyst account.
                    </p>
                  {/if}
                </Field.Field>
              {/snippet}
            </clearForm.Field>
            <div class="flex justify-end">
              <Button disabled={clearBusy.current} type="submit">Review the clearance</Button>
            </div>
          </form>

          <ConfirmDialog
            bind:open={clearOpen}
            confirmLabel="Clear the student to start"
            description={effect}
            onConfirm={() => {
              clearApproved = true;
              void clearForm.handleSubmit();
            }}
            title={`Clear ${folder.studentName ?? "the student"} to start OJT?`}
          />

          <form
            action="?/decide"
            class="grid gap-3 border-t border-border pt-4"
            method="POST"
            novalidate
            onsubmit={(event) => {
              event.preventDefault();
              if (!returnBusy.current) {
                void returnForm.handleSubmit();
              }
            }}
          >
            <input name="decision" type="hidden" value="returned" />
            <input name="assignment" type="hidden" value={data.scope.assignmentId} />
            <returnForm.Field name="expectedRevision">
              {#snippet children(field)}
                <input name={field.name} type="hidden" value={field.state.value} />
              {/snippet}
            </returnForm.Field>
            <returnForm.Field name="reason">
              {#snippet children(field)}
                {@const error = returnError("reason")}
                <Field.Field data-invalid={error ? true : undefined}>
                  <Field.Label for="return-reason">Return the full set</Field.Label>
                  <Input
                    aria-describedby={error ? "return-reason-error" : undefined}
                    aria-invalid={error ? "true" : undefined}
                    id="return-reason"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    placeholder="The MOA has no attorney seal."
                    value={field.state.value}
                  />
                  {#if error}
                    <Field.Error id="return-reason-error" errors={[{ message: error }]} />
                  {:else}
                    <p class="text-[13px] text-muted-foreground">
                      The student reads this reason and brings the corrected set.
                    </p>
                  {/if}
                </Field.Field>
              {/snippet}
            </returnForm.Field>
            <div class="flex justify-end">
              <Button disabled={returnBusy.current} type="submit" variant="outline">Return the folder</Button>
            </div>
          </form>
        {/if}
      </CardContent>
    </Card>
  </div>
</div>

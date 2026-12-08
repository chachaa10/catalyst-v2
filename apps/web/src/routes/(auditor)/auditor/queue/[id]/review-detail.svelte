<script lang="ts">
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import DownloadIcon from "@lucide/svelte/icons/download";
  import { Schema } from "effect";
  import { untrack } from "svelte";
  import { z } from "zod";

  import {
    Banner,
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
    companyTone,
    formatDate,
    reviewTone,
    statusLabel
  } from "#lib/ojt/format.js";
  import type { ReviewRequestDetail } from "#lib/ojt/views.js";

  import type { PageProps } from "./$types";
  import { auditorQueueOptions } from "@/routes/(auditor)/auditor/queue/queue-query.js";
  import type {
    ReviewAction,
    ReviewFailure,
    ReviewResult,
  } from "./review.js";
  import { reviewDetailOptions, writeReview } from "./review-query.js";
  import ReviewClaimForm from "./review-claim-form.svelte";
  import ReviewConflictForm from "./review-conflict-form.svelte";
  import ReviewDecisionForm from "./review-decision-form.svelte";
  import type { DecideValues, ReviewFieldErrors } from "./schema.js";

  let { data, form }: Pick<PageProps, "data" | "form"> = $props();

  const client = useQueryClient();

  const reviewKindSchema = z.enum(["company", "representative"]);

  const reviewStatusSchema = z.enum([
    "draft",
    "in_review",
    "approved",
    "rejected",
    "returned",
  ]);

  const reviewFailureSchema = z.object({
    code: z.string(),
    error: z.string(),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
    values: z
      .object({
        assignment: z.string(),
        decision: z.enum(["approved", "rejected", "returned"]),
        expectedRevision: z.string(),
        reason: z.string(),
        requestId: z.string(),
      })
      .optional(),
  });

  const detailOf = (value: typeof data.request) => {
    const kind = reviewKindSchema.safeParse(value.kind);
    const status = reviewStatusSchema.safeParse(value.status);

    if (!kind.success || !status.success) {
      throw new Error("The review request has an unexpected shape.");
    }

    const detail: ReviewRequestDetail = {
      ...value,
      kind: kind.data,
      status: status.data,
    };

    return detail;
  };

  const failureOf = (value: {
    code: string;
    error: string;
    fieldErrors?: ReviewFieldErrors | undefined;
    values?: DecideValues | undefined;
  }) => {
    const failure: ReviewFailure = { code: value.code, error: value.error };

    if (value.fieldErrors !== undefined) {
      failure.fieldErrors = value.fieldErrors;
    }

    if (value.values !== undefined) {
      failure.values = value.values;
    }

    return failure;
  };

  const writeResultOf = (value: Awaited<ReturnType<typeof writeReview>>) => {
    if ("outcome" in value && value.outcome !== undefined) {
      return { ok: true, outcome: value.outcome } satisfies ReviewResult;
    }

    if ("failure" in value) {
      const parsed = reviewFailureSchema.safeParse(value.failure);

      if (parsed.success) {
        return { ok: false, failure: failureOf(parsed.data) } satisfies ReviewResult;
      }
    }

    return {
      ok: false,
      failure: {
        code: "INTERNAL",
        error: "Could not save the review change. Try again.",
      } satisfies ReviewFailure,
    } satisfies ReviewResult;
  };

  const detail = $derived(detailOf(data.request));

  const options = $derived(
    reviewDetailOptions(client, data.scope, detail.id, detail)
  );

  const queueOptions = $derived(
    auditorQueueOptions(client, data.scope, "", [])
  );

  const query = createQuery(() => options);
  const request = $derived(query.data ?? data.request);

  
  
  $effect(() => {
    client.setQueryData(options.queryKey, detail);
  });

  const isText = (value: unknown): value is string =>
    Schema.is(Schema.String)(value);

  const isStringArrayRecord = (
    value: unknown
  ): value is Record<string, string[]> =>
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every(
      (entry) =>
        Array.isArray(entry) &&
        entry.every(isText)
    );

  const isDecideValues = (value: unknown): value is DecideValues =>
    typeof value === "object" &&
    value !== null &&
    "assignment" in value &&
    typeof value.assignment === "string" &&
    "requestId" in value &&
    typeof value.requestId === "string" &&
    "decision" in value &&
    (value.decision === "approved" ||
      value.decision === "returned" ||
      value.decision === "rejected") &&
    "expectedRevision" in value &&
    typeof value.expectedRevision === "string" &&
    "reason" in value &&
    typeof value.reason === "string";

  const initial = untrack(() => form);

  const initialFailure = (() => {
    if (
      !initial ||
      !("message" in initial) ||
      !isText(initial.message) ||
      initial.message.length === 0
    ) {
      return null;
    }

    return failureOf({
      code:
        "code" in initial && isText(initial.code)
          ? initial.code
          : "VALIDATION",
      error: initial.message,
      fieldErrors:
        "fieldErrors" in initial && isStringArrayRecord(initial.fieldErrors)
          ? initial.fieldErrors
          : undefined,
      values:
        "values" in initial && isDecideValues(initial.values)
          ? initial.values
          : undefined,
    });
  })();

  const initialNotice =
    initial && "notice" in initial && isText(initial.notice)
      ? initial.notice
      : null;

  let failure = $state.raw<ReviewFailure | null>(initialFailure);
  let notice = $state(initialNotice ?? "");
  let status = $state("");
  let pending = $state(false);

  const write = async (action: ReviewAction) => {
    if (pending) {
      return false;
    }

    pending = true;
    failure = null;
    notice = "";
    status = "Saving review change…";

    const result = writeResultOf(
      await writeReview(
        client,
        options,
        queueOptions,
        data.scope,
        data.request.id,
        action
      )
    );

    pending = false;

    if (!result.ok) {
      const { failure: nextFailure } = result;
      failure = nextFailure;
      status = "";

      return false;
    }

    if (result.outcome.status === "unchanged") {
      const { message } = result.outcome;
      status = message;

      return false;
    }

    const { notice: nextNotice } = result.outcome;
    notice = nextNotice;
    status = "";

    return true;
  };

  const claim = () =>
    write({
      action: "claim",
      values: {
        assignment: data.scope.assignmentId,
        requestId: data.request.id,
      },
    });

  const conflict = () =>
    write({
      action: "conflict",
      values: {
        assignment: data.scope.assignmentId,
        requestId: data.request.id,
      },
    });

  const decide = (values: DecideValues) =>
    write({ action: "decide", values });
</script>

<svelte:head>
  <title>Review request · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${request.companyName} · ${request.kindLabel} · sent ${formatDate(request.submittedAt)}`}
    title="Review request"
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(request.status)} tone={reviewTone[request.status]} />
      <Button href="/auditor/queue" variant="outline">Back to the queue</Button>
    {/snippet}
  </PageHeader>

  {#if failure}
    <Banner description={failure.error} tone="error" />
  {/if}
  {#if notice}
    <Banner description={notice} tone="success" />
  {/if}
  <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>
  {#if query.isRefetchError}
    <p class="text-sm text-destructive" role="alert">The request could not refresh. Reopen it to check the evidence.</p>
  {/if}

  <div class="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
    <Card aria-labelledby="review-evidence-title">
      <CardHeader>
        <CardTitle class="text-lg font-semibold" id="review-evidence-title">The evidence</CardTitle>
        <CardDescription>
          Compare the document with the legal details. You read no student record.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <dl class="grid gap-2 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Check</dt>
            <dd class="font-medium text-foreground">{request.kindLabel}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Decision owner</dt>
            <dd class="text-foreground">
              {request.auditorName ?? "No owner yet"}
            </dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Legal name</dt>
            <dd class="font-medium text-foreground">{request.legalName}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Registration number</dt>
            <dd class="text-foreground">{request.registrationNumber ?? "Not stated"}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Representative</dt>
            <dd class="text-foreground">{request.representativeName}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Representative email</dt>
            <dd class="text-foreground">{request.representativeEmail ?? "Not stated"}</dd>
          </div>
        </dl>

        {#if request.evidence.length === 0}
          <Banner description="Catalyst holds no evidence file for this request." tone="warning" />
        {:else}
          <ul class="grid gap-2">
            {#each request.evidence as evidence (`${evidence.label}-${evidence.file.href}`)}
              <li class="rounded-lg border border-border bg-card p-3 text-sm">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-medium text-foreground">{evidence.label}</span>
                  <StatusBadge
                    label={statusLabel(evidence.status)}
                    tone={companyTone[evidence.status]}
                  />
                </div>
                <p class="mt-1 text-[13px] text-muted-foreground">
                  {evidence.file.fileName}
                </p>
                <Button class="mt-2" href={evidence.file.href} size="sm" variant="outline">
                  <DownloadIcon class="size-4" aria-hidden="true" />
                  Download the evidence
                </Button>
                {#if evidence.returnReason}
                  <p class="mt-1 text-[13px] leading-5 text-foreground">
                    Earlier reason: {evidence.returnReason}
                  </p>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}

        {#if request.history.length > 0}
          <div>
            <h3 class="text-sm font-semibold text-foreground">History</h3>
            <ul class="mt-2 grid gap-1 text-[13px] text-muted-foreground">
              {#each request.history as entry (entry.id)}
                <li>
                  {formatDate(entry.at)} · {entry.actorName} · {entry.action}
                  {#if entry.reason}
                    · {entry.reason}
                  {/if}
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </CardContent>
    </Card>

    <section
      aria-labelledby="review-decision-title"
      class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5"
    >
      <header class="grid gap-1">
        <h2 class="text-lg leading-snug font-semibold" id="review-decision-title">The decision</h2>
        <p class="max-w-prose leading-relaxed text-muted-foreground">
          One owner decides each check. Registration approval does not approve a person.
        </p>
      </header>
      <div class="space-y-6">
        {#if request.canClaim}
          <ReviewClaimForm caseId={data.request.id} disabled={pending} onClaim={claim} scope={data.scope} />
        {/if}

        {#if request.canDecide}
          <ReviewDecisionForm
            answer="approved"
            caseId={data.request.id}
            disabled={pending}
            {failure}
            onDecide={decide}
            revision={String(request.latestRevision ?? "")}
            scope={data.scope}
          />
          <ReviewDecisionForm
            answer="returned"
            caseId={data.request.id}
            disabled={pending}
            {failure}
            onDecide={decide}
            revision={String(request.latestRevision ?? "")}
            scope={data.scope}
          />
          <ReviewDecisionForm
            answer="rejected"
            caseId={data.request.id}
            disabled={pending}
            {failure}
            onDecide={decide}
            revision={String(request.latestRevision ?? "")}
            scope={data.scope}
          />
        {:else if !request.canClaim}
          <Banner
            description="No decision is open to your account on this request."
            tone="info"
          />
        {/if}

        {#if request.canDeclareConflict}
          <ReviewConflictForm caseId={data.request.id} disabled={pending} onConflict={conflict} scope={data.scope} />
        {/if}
      </div>
    </section>
  </div>
</div>

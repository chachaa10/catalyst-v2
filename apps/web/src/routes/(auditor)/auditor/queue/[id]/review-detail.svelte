<script lang="ts">
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import DownloadIcon from "@lucide/svelte/icons/download";
  import { untrack } from "svelte";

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

  import type { PageProps } from "./$types";
  import { auditorQueueOptions } from "../queue-query.js";
  import type { ReviewAction, ReviewFailure } from "./review.js";
  import { reviewDetailOptions, writeReview } from "./review-query.js";
  import ReviewClaimForm from "./review-claim-form.svelte";
  import ReviewConflictForm from "./review-conflict-form.svelte";
  import ReviewDecisionForm from "./review-decision-form.svelte";
  import type { DecideValues, ReviewFieldErrors } from "./schema.js";

  let { data, form }: Pick<PageProps, "data" | "form"> = $props();

  const client = useQueryClient();
  const options = $derived(
    reviewDetailOptions(client, data.scope, data.request.id, data.request)
  );
  const queueOptions = $derived(
    auditorQueueOptions(client, data.scope, "", [])
  );
  const query = createQuery(() => options);
  const request = $derived(query.data ?? data.request);

  // The load owns the first render. A navigation brings its fresh copy into
  // the scoped cache instead of serving an older browser copy.
  $effect(() => {
    client.setQueryData(options.queryKey, data.request);
  });

  const initial = untrack(() => form);
  const initialFailure = ((): ReviewFailure | null => {
    if (!initial || !("message" in initial) || !initial.message) {
      return null;
    }
    return {
      code:
        "code" in initial && typeof initial.code === "string"
          ? initial.code
          : "VALIDATION",
      error: initial.message,
      fieldErrors:
        "fieldErrors" in initial
          ? (initial.fieldErrors as ReviewFieldErrors | undefined)
          : undefined,
      values:
        "values" in initial
          ? (initial.values as DecideValues | undefined)
          : undefined,
    };
  })();
  const initialNotice =
    initial && "notice" in initial && typeof initial.notice === "string"
      ? initial.notice
      : null;

  let failure = $state.raw<ReviewFailure | null>(initialFailure);
  let notice = $state(initialNotice ?? "");
  let status = $state("");
  let pending = $state(false);

  const write = async (action: ReviewAction): Promise<boolean> => {
    if (pending) {
      return false;
    }
    pending = true;
    failure = null;
    notice = "";
    status = "Saving review change…";
    const result = await writeReview(
      client,
      options,
      queueOptions,
      data.scope,
      data.request.id,
      action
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

  const claim = (): Promise<boolean> =>
    write({
      action: "claim",
      values: {
        assignment: data.scope.assignmentId,
        requestId: data.request.id,
      },
    });

  const conflict = (): Promise<boolean> =>
    write({
      action: "conflict",
      values: {
        assignment: data.scope.assignmentId,
        requestId: data.request.id,
      },
    });

  const decide = (values: DecideValues): Promise<boolean> =>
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

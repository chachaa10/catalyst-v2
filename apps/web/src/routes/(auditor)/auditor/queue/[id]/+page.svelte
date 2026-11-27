<script lang="ts">
  import { enhance } from "$app/forms";
  import DownloadIcon from "@lucide/svelte/icons/download";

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
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    companyTone,
    formatDate,
    reviewTone,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const request = $derived(data.request);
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

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  <div class="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The evidence</CardTitle>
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

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The decision</CardTitle>
        <CardDescription>
          One owner decides each check. Registration approval does not approve a person.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-6">
        {#if request.canClaim}
          <form action="?/claim" method="POST" use:enhance>
            <Button type="submit">Claim the request</Button>
          </form>
        {/if}

        {#if request.canDecide}
          <form action="?/decide" class="grid gap-3" method="POST" use:enhance>
            <input name="decision" type="hidden" value="approved" />
            <input
              name="expectedRevision"
              type="hidden"
              value={request.latestRevision ?? ""}
            />
            <Button type="submit">Approve</Button>
          </form>

          <form action="?/decide" class="grid gap-3 border-t border-border pt-4" method="POST" use:enhance>
            <input name="decision" type="hidden" value="returned" />
            <input
              name="expectedRevision"
              type="hidden"
              value={request.latestRevision ?? ""}
            />
            <div class="grid gap-1.5">
              <Label for="return-reason">Return for correction</Label>
              <Input
                id="return-reason"
                name="reason"
                placeholder="The document date does not match the profile."
              />
            </div>
            <div class="flex justify-end">
              <Button type="submit" variant="outline">Return the request</Button>
            </div>
          </form>

          <form action="?/decide" class="grid gap-3 border-t border-border pt-4" method="POST" use:enhance>
            <input name="decision" type="hidden" value="rejected" />
            <input
              name="expectedRevision"
              type="hidden"
              value={request.latestRevision ?? ""}
            />
            <div class="grid gap-1.5">
              <Label for="reject-reason">Reject with a reason</Label>
              <Input
                id="reject-reason"
                name="reason"
                placeholder="The document is not a registration of this company."
              />
            </div>
            <div class="flex justify-end">
              <Button type="submit" variant="outline">Reject the request</Button>
            </div>
          </form>
        {:else if !request.canClaim}
          <Banner
            description="No decision is open to your account on this request."
            tone="info"
          />
        {/if}

        {#if request.canDeclareConflict}
          <form action="?/conflict" class="grid gap-3 border-t border-border pt-4" method="POST" use:enhance>
            <p id="conflict-help" class="text-muted-foreground">
              If you declare a conflict, you lose access to this request and cannot claim it again.
            </p>
            <Button aria-describedby="conflict-help" class="justify-self-start" type="submit" variant="outline">
              Declare a conflict
            </Button>
          </form>
        {/if}
      </CardContent>
    </Card>
  </div>
</div>

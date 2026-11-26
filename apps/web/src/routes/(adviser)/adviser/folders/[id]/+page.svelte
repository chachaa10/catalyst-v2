<script lang="ts">
  import { enhance } from "$app/forms";

  import { Banner, ConfirmDialog, PageHeader, StatusBadge } from "#lib/components/app/index.js";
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
    checkClearanceDecision,
    clearanceDecisionEffect
  } from "#lib/ojt/clearance-decision.js";
  import {
    clearanceTone,
    formatDate,
    statusLabel
  } from "#lib/ojt/format.js";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  interface DecisionFormResult {
    fieldErrors?: Record<string, string>;
    message?: string;
    notice?: string;
  }

  let { data, form }: PageProps = $props();

  const result = $derived(form as DecisionFormResult | null);
  const folder = $derived(data.folder);
  const submissions = $derived(folder.clearance.submissions);
  const latest = $derived(submissions.at(-1) ?? null);
  // A copy waits for the check. That copy alone accepts a decision.
  const waits = $derived(folder.state === "needs_review");

  let startsAt = $state("");
  let endsAt = $state("");
  let supervisorName = $state("");
  let reason = $state("");
  let clearOpen = $state(false);
  let localErrors = $state<Record<string, string>>({});
  let clearForm = $state<HTMLFormElement>();

  const errorFor = (field: string) =>
    result?.fieldErrors?.[field] ?? localErrors[field] ?? "";

  /** The tone of one earlier copy. A copy in review waited for the adviser. */
  const copyTone = (decision: "cleared" | "in_review" | "returned") =>
    clearanceTone[decision === "returned" ? "returned" : "needs_review"];

  const effect = $derived(
    clearanceDecisionEffect({
      companyName: folder.clearance.hostName,
      decision: "cleared",
      endsAt,
      startsAt,
      studentName: folder.studentName ?? "The student"
    })
  );

  /** Check the fields, then name the record and the effect before the clear. */
  const review = () => {
    const check = checkClearanceDecision({
      decision: "cleared",
      endsAt,
      // The screen names the copy that waits. The hidden field posts the same.
      expectedRevision: folder.revision,
      reason,
      startsAt,
      supervisorName
    });
    localErrors = check.fieldErrors;
    if (check.ok) {
      clearOpen = true;
    }
  };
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
      <StatusBadge label={statusLabel(folder.state)} tone={clearanceTone[folder.state]} />
      <Button href="/adviser/placements" variant="outline">Back to the students</Button>
    {/snippet}
  </PageHeader>

  {#if result?.message}
    <Banner description={result.message} tone="error" />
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
            bind:this={clearForm}
            class="grid gap-3"
            method="POST"
            use:enhance
          >
            <input name="decision" type="hidden" value="cleared" />
            <input name="expectedRevision" type="hidden" value={folder.revision} />
            <p class="text-sm font-semibold text-foreground">
              Start of OJT
            </p>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="grid gap-1.5">
                <Label for="clear-start">Start date</Label>
                <Input
                  aria-describedby={errorFor("startsAt") ? "clear-start-error" : undefined}
                  aria-invalid={errorFor("startsAt") ? "true" : undefined}
                  bind:value={startsAt}
                  id="clear-start"
                  name="startsAt"
                  type="date"
                />
                {#if errorFor("startsAt")}
                  <p class="text-[13px] font-medium text-destructive" id="clear-start-error" role="alert">
                    {errorFor("startsAt")}
                  </p>
                {/if}
              </div>
              <div class="grid gap-1.5">
                <Label for="clear-end">End date</Label>
                <Input
                  aria-describedby={errorFor("endsAt") ? "clear-end-error" : undefined}
                  aria-invalid={errorFor("endsAt") ? "true" : undefined}
                  bind:value={endsAt}
                  id="clear-end"
                  name="endsAt"
                  type="date"
                />
                {#if errorFor("endsAt")}
                  <p class="text-[13px] font-medium text-destructive" id="clear-end-error" role="alert">
                    {errorFor("endsAt")}
                  </p>
                {/if}
              </div>
            </div>
            <div class="grid gap-1.5">
              <Label for="clear-supervisor">Company supervisor</Label>
              <Input
                aria-describedby={errorFor("supervisorName") ? "clear-supervisor-error" : undefined}
                aria-invalid={errorFor("supervisorName") ? "true" : undefined}
                bind:value={supervisorName}
                id="clear-supervisor"
                name="supervisorName"
                placeholder="Maria Cruz"
              />
              {#if errorFor("supervisorName")}
                <p class="text-[13px] font-medium text-destructive" id="clear-supervisor-error" role="alert">
                  {errorFor("supervisorName")}
                </p>
              {:else}
                <p class="text-[13px] text-muted-foreground">
                  The supervisor signs the weekly reports. That person needs no Catalyst account.
                </p>
              {/if}
            </div>
            <div class="flex justify-end">
              <Button onclick={review} type="button">Review the clearance</Button>
            </div>
          </form>

          <ConfirmDialog
            bind:open={clearOpen}
            confirmLabel="Clear the student to start"
            description={effect}
            onConfirm={() => clearForm?.requestSubmit()}
            title={`Clear ${folder.studentName ?? "the student"} to start OJT?`}
          />

          <form
            action="?/decide"
            class="grid gap-3 border-t border-border pt-4"
            method="POST"
            use:enhance
          >
            <input name="decision" type="hidden" value="returned" />
            <input name="expectedRevision" type="hidden" value={folder.revision} />
            <div class="grid gap-1.5">
              <Label for="return-reason">Return the full set</Label>
              <Input
                aria-describedby={errorFor("reason") ? "return-reason-error" : undefined}
                aria-invalid={errorFor("reason") ? "true" : undefined}
                bind:value={reason}
                id="return-reason"
                name="reason"
                placeholder="The MOA has no attorney seal."
              />
              {#if errorFor("reason")}
                <p class="text-[13px] font-medium text-destructive" id="return-reason-error" role="alert">
                  {errorFor("reason")}
                </p>
              {:else}
                <p class="text-[13px] text-muted-foreground">
                  The student reads this reason and brings the corrected set.
                </p>
              {/if}
            </div>
            <div class="flex justify-end">
              <Button type="submit" variant="outline">Return the folder</Button>
            </div>
          </form>
        {/if}
      </CardContent>
    </Card>
  </div>
</div>

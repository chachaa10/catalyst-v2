<script lang="ts">
  import { enhance } from "$app/forms";
  import FolderUpIcon from "@lucide/svelte/icons/folder-up";

  import {
    Banner,
    FileUpload,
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
    clearanceTone,
    formatDate,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const clearance = $derived(data.clearance.ok ? data.clearance.value : null);
  const placement = $derived(data.placement.ok ? data.placement.value : null);

  const canSubmit = $derived(
    clearance === null ||
      clearance.state === "none" ||
      clearance.state === "returned"
  );

  const latest = $derived(clearance?.submissions.at(-1) ?? null);
</script>

<svelte:head>
  <title>Initial folder · Catalyst</title>
  <meta
    name="description"
    content="Your initial folder for the adviser check before OJT starts."
  />
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="The adviser checks the signed acceptance form and the sealed MOA and SCR. You can start only after the adviser clears the folder."
    title="Initial folder"
  >
    {#snippet actions()}
      {#if clearance}
        <StatusBadge
          label={statusLabel(clearance.state)}
          tone={clearanceTone[clearance.state]}
        />
      {/if}
      <Button href="/student/templates" variant="outline">Read the forms</Button>
    {/snippet}
  </PageHeader>

  {#if form?.message}
    <Banner description={form.message} title="The folder was not sent" tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}
  {#if !data.clearance.ok}
    <Banner
      description={data.clearance.failure.message}
      title="The folder record is not available"
      tone="warning"
    />
  {/if}

  {#if clearance?.state === "cleared"}
    <Banner
      description="The adviser cleared the folder. You can start OJT and keep the original signed papers."
      title="Cleared to start"
      tone="success"
    />
  {:else if clearance?.state === "returned"}
    <Banner
      description={latest?.returnReason ?? "The adviser named an item to correct."}
      title="The adviser returned the folder"
      tone="error"
    />
  {:else if clearance?.state === "needs_review"}
    <Banner
      description="No action is needed while the adviser checks the folder."
      title="The folder is with your adviser"
      tone="info"
    />
  {/if}

  {#if placement}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Placement on record</CardTitle>
        <CardDescription>
          {placement.companyName} · {placement.programCode} · started {formatDate(placement.startedAt)}
        </CardDescription>
      </CardHeader>
      <CardContent class="text-sm text-muted-foreground">
        Adviser {placement.adviserName} · Supervisor {placement.supervisorName ?? "not named"}
      </CardContent>
    </Card>
  {/if}

  {#if canSubmit}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Send the full set</CardTitle>
        <CardDescription>
          Send all three items in one submission. Keep the paper copies with you, the company, and the adviser.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          action="?/submit"
          class="grid gap-4"
          enctype="multipart/form-data"
          method="POST"
          use:enhance
        >
          <FileUpload
            description="Signed by the company. One PDF, up to 10 MB."
            id="company-acceptance"
            label="Company acceptance form"
            name="companyAcceptance"
          />
          <FileUpload
            description="Carries the attorney seal. One PDF, up to 10 MB."
            id="moa"
            label="Memorandum of Agreement"
            name="memorandum"
          />
          <FileUpload
            description="Carries the attorney seal and the guardian permission. One PDF, up to 10 MB."
            id="scr"
            label="Statement of Co-Responsibility"
            name="statementOfCoResponsibility"
          />

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="grid gap-1.5">
              <Label for="outside-name">Outside company name</Label>
              <Input id="outside-name" name="outsideCompanyName" />
              <p class="text-[13px] text-muted-foreground">
                Fill these two fields only when the company has no Catalyst posting.
              </p>
            </div>
            <div class="grid gap-1.5">
              <Label for="outside-address">Outside company address</Label>
              <Input id="outside-address" name="outsideCompanyAddress" />
            </div>
          </div>

          <div class="flex justify-end">
            <Button type="submit">
              <FolderUpIcon class="size-4" aria-hidden="true" />
              Submit the full set
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  {:else if clearance?.state === "cleared"}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Next step</CardTitle>
        <CardDescription>
          Keep private notes during the week, then report each week for the supervisor signature.
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-wrap gap-2">
        <Button href="/student/war">Open weekly reports</Button>
        <Button href="/student/journal" variant="outline">Open the journal</Button>
      </CardContent>
    </Card>
  {/if}

  {#if clearance && clearance.submissions.length > 0}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Folder history</CardTitle>
        <CardDescription>
          A returned folder does not start OJT. Send the corrected full set.
        </CardDescription>
      </CardHeader>
      <CardContent class="grid gap-3">
        {#each clearance.submissions as submission (submission.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-semibold text-foreground">
                Submission {submission.revision}
              </p>
              <StatusBadge
                label={statusLabel(submission.decision)}
                tone={clearanceTone[submission.decision === "cleared" ? "cleared" : submission.decision === "returned" ? "returned" : "needs_review"]}
              />
            </div>
            <p class="mt-1 text-[13px] text-muted-foreground">
              Sent {formatDate(submission.submittedAt)}
              {#if submission.decidedAt}
                · decided {formatDate(submission.decidedAt)}
              {/if}
            </p>
            <ul class="mt-2 grid gap-1 text-[13px] text-muted-foreground">
              {#each submission.evidence as evidence (evidence.kind)}
                <li>{evidence.file.fileName} · {statusLabel(evidence.kind)}</li>
              {/each}
            </ul>
            {#if submission.returnReason}
              <p class="mt-2 text-[13px] leading-5 text-foreground">
                Reason: {submission.returnReason}
              </p>
            {/if}
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>

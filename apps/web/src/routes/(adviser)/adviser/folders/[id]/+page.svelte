<script lang="ts">
  import { enhance } from "$app/forms";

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
    clearanceTone,
    formatDate,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const folder = $derived(data.folder);
  const latest = $derived(folder.clearance.submissions.at(-1) ?? null);
  const decided = $derived(folder.state === "cleared");
</script>

<svelte:head>
  <title>Folder check · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${folder.studentName ?? "Student not named"} · ${folder.programCode ?? "Program not recorded"} · ${folder.companyName}`}
    title="Initial folder check"
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(folder.state)} tone={clearanceTone[folder.state]} />
      <Button href="/adviser/placements" variant="outline">Back to the students</Button>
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
        <CardTitle class="text-lg font-semibold">The folder</CardTitle>
        <CardDescription>
          Check the signed acceptance form and the sealed MOA and SCR. A portal copy does not replace the paper.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <dl class="grid gap-2 text-sm">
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

        {#if latest?.returnReason}
          <Banner description={latest.returnReason} title="Earlier reason" tone="error" />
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
        {#if decided}
          <Banner
            description="The folder is cleared. The student can record the OJT weeks."
            tone="success"
          />
        {:else}
          <form action="?/decide" class="grid gap-3" method="POST" use:enhance>
            <input name="decision" type="hidden" value="cleared" />
            <p class="text-sm font-semibold text-foreground">
              Start of OJT
            </p>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="grid gap-1.5">
                <Label for="clear-start">Start date</Label>
                <Input id="clear-start" name="startsAt" type="date" />
              </div>
              <div class="grid gap-1.5">
                <Label for="clear-end">End date</Label>
                <Input id="clear-end" name="endsAt" type="date" />
              </div>
            </div>
            <div class="grid gap-1.5">
              <Label for="clear-supervisor">Company supervisor</Label>
              <Input
                id="clear-supervisor"
                name="supervisorName"
                placeholder="Maria Cruz"
              />
              <p class="text-[13px] text-muted-foreground">
                The supervisor signs the weekly reports. That person needs no Catalyst account.
              </p>
            </div>
            <div class="flex justify-end">
              <Button type="submit">Clear the student to start</Button>
            </div>
          </form>

          <form
            action="?/decide"
            class="grid gap-3 border-t border-border pt-4"
            method="POST"
            use:enhance
          >
            <input name="decision" type="hidden" value="returned" />
            <div class="grid gap-1.5">
              <Label for="return-reason">Return the full set</Label>
              <Input
                id="return-reason"
                name="reason"
                placeholder="The MOA has no attorney seal."
              />
              <p class="text-[13px] text-muted-foreground">
                The student reads this reason and brings the corrected set.
              </p>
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

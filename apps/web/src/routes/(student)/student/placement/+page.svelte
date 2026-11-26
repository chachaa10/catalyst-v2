<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "$app/forms";
  import DownloadIcon from "@lucide/svelte/icons/download";
  import FileTextIcon from "@lucide/svelte/icons/file-text";
  import FolderUpIcon from "@lucide/svelte/icons/folder-up";
  import { onDestroy, untrack } from "svelte";

  import {
    Banner,
    FileUpload,
    FormActions,
    LiveRegion,
    LoadingButton,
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
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    RadioGroup,
    RadioGroupItem
  } from "#lib/components/ui/radio-group/index.js";
  import {
    checkFolderInput,
    clearanceDocumentRules
  } from "#lib/ojt/clearance.js";
  import type { FolderRoute } from "#lib/ojt/clearance.js";
  import {
    clearanceTone,
    formatDate,
    statusLabel
  } from "#lib/ojt/format.js";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";
  import { cn } from "#lib/utils.js";

  import type { PageProps } from "./$types";

  interface FolderValuesView {
    outsideCompanyAddress?: string;
    outsideCompanyName?: string;
    route?: string;
  }

  interface FolderFormResult {
    fieldErrors?: Record<string, string>;
    message?: string;
    notice?: string;
    values?: FolderValuesView;
  }

  let { data, form }: PageProps = $props();

  const actionForm = $derived(form as FolderFormResult | null);
  const fieldErrors = $derived(actionForm?.fieldErrors ?? {});
  const clearance = $derived(data.clearance.ok ? data.clearance.value : null);
  const placement = $derived(data.placement.ok ? data.placement.value : null);
  const acceptedOffer = $derived(data.acceptedOffer);
  const templates = $derived(data.templates.ok ? data.templates.value : []);
  const latest = $derived(clearance?.submissions.at(-1) ?? null);
  const receipt = $derived(
    clearance?.state === "needs_review" ? latest : null
  );

  const canSubmit = $derived(
    data.clearance.ok &&
      (clearance === null ||
        clearance.state === "none" ||
        clearance.state === "returned")
  );

  const initialRoute = (): FolderRoute => {
    const saved = actionForm?.values?.route;
    if (saved === "outside" || saved === "portal") {
      return saved;
    }
    return acceptedOffer ? "portal" : "outside";
  };

  let route = $state<string>(untrack(initialRoute));
  let outsideCompanyName = $state(
    untrack(() => actionForm?.values?.outsideCompanyName ?? "")
  );
  let outsideCompanyAddress = $state(
    untrack(() => actionForm?.values?.outsideCompanyAddress ?? "")
  );
  let companyAcceptance = $state<File | null>(null);
  let memorandum = $state<File | null>(null);
  let statementOfCoResponsibility = $state<File | null>(null);
  let sending = $state(false);
  let unknown = $state(false);
  let slow = $state(false);
  let slowTimer: ReturnType<typeof setTimeout> | undefined;

  onDestroy(() => clearTimeout(slowTimer));

  const templateFor = (kind: string) =>
    templates.find((row) => row.kind === kind) ?? null;

  const errorFor = (field: string) => fieldErrors[field] ?? "";

  /** The tone of one folder copy. A copy in review waits for the adviser. */
  const submissionTone = (decision: "cleared" | "in_review" | "returned") =>
    clearanceTone[decision === "in_review" ? "needs_review" : decision];

  const enhanceSubmit: SubmitFunction = () => {
    sending = true;
    unknown = false;
    slow = false;
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => {
      if (sending) {
        slow = true;
      }
    }, 8000);

    return async ({ result, update }) => {
      clearTimeout(slowTimer);
      sending = false;
      slow = false;
      if (result.type === "error") {
        // The server may have saved the folder. Check before a retry.
        unknown = true;
        return;
      }
      if (result.type === "failure") {
        await update({ reset: false });
        return;
      }
      await update();
    };
  };
</script>

<svelte:head>
  <title>Initial folder · Catalyst</title>
  <meta
    name="description"
    content="Send the signed initial folder to your OJT Adviser."
  />
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Send the company acceptance form, the MOA, and the SCR in one folder. Your adviser checks the folder. Receipt is not permission to start."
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

  <LiveRegion
    message={sending
      ? "Sending the folder."
      : unknown
        ? "The send result is unknown. Check the send before you try again."
        : (actionForm?.notice ?? "")}
  />

  {#if actionForm?.message}
    <Banner
      description={actionForm.message}
      title="The folder was not sent"
      tone="error"
    />
  {/if}
  {#if actionForm?.notice}
    <Banner description={actionForm.notice} tone="success" />
  {/if}
  {#if unknown}
    <Banner
      description="The connection failed before the receipt arrived. Check the send before you try again. The receipt shows here if the adviser has the folder."
      title="The send result is unknown"
      tone="warning"
    >
      {#snippet action()}
        <Button href="/student/placement" variant="outline">
          Check the send
        </Button>
      {/snippet}
    </Banner>
  {:else if slow && sending}
    <Banner
      description="The connection is slow. Keep this page open. If the connection fails, check the send before you try again."
      title="The send is still in progress"
      tone="info"
    />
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
      description="Read the reason beside the checklist. Then send the full corrected set. Earlier versions stay in the folder history."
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
          {placement.companyName} · {placement.programCode} · started {formatDate(
            placement.startedAt
          )}
        </CardDescription>
      </CardHeader>
      <CardContent class="text-sm text-muted-foreground">
        Adviser {placement.adviserName} · Supervisor {placement.supervisorName ??
          "not named"}
      </CardContent>
    </Card>
  {/if}

  {#if receipt}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Send receipt</CardTitle>
        <CardDescription>
          The adviser holds this folder. A repeat send returns this same
          receipt.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge label="Waiting for the adviser" tone="warning" />
          <span class="text-sm text-muted-foreground">
            Revision {receipt.revision}
          </span>
        </div>

        <dl class="grid gap-2 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Company</dt>
            <dd class="font-medium text-foreground">{clearance?.hostName}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Received</dt>
            <dd class="font-medium text-foreground">
              {formatManilaDateTime(receipt.submittedAt)}
            </dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Next actor</dt>
            <dd class="font-medium text-foreground">
              {clearance?.adviserName ?? "Your OJT Adviser"}
            </dd>
          </div>
        </dl>

        <ul class="grid gap-2">
          {#each receipt.evidence as evidence (evidence.kind)}
            <li
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3"
            >
              <div class="flex min-w-0 items-center gap-2">
                <FileTextIcon
                  class="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-foreground">
                    {evidence.file.fileName}
                  </p>
                  <p class="text-[13px] text-muted-foreground">
                    {statusLabel(evidence.kind)}
                  </p>
                </div>
              </div>
              <Button href={evidence.file.href} size="sm" variant="ghost">
                Download
              </Button>
            </li>
          {/each}
        </ul>

        <Banner
          description="The adviser must clear the folder before OJT starts. A receipt or an accepted offer is not permission to start."
          title="Do not start OJT yet"
          tone="warning"
        />
      </CardContent>
    </Card>
  {/if}

  {#if clearance && clearance.submissions.length > 0}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Folder history</CardTitle>
        <CardDescription>
          Every copy stays in the record. The adviser reads the newest copy, and
          an earlier version keeps its reason and its files.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul class="grid gap-3">
          {#each [...clearance.submissions].reverse() as copy (copy.id)}
            <li class="rounded-lg border border-border bg-card p-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-semibold text-foreground">Revision {copy.revision}</p>
                <StatusBadge
                  label={statusLabel(copy.decision)}
                  tone={submissionTone(copy.decision)}
                />
              </div>
              <p class="text-[13px] text-muted-foreground">
                Sent {formatManilaDateTime(copy.submittedAt)}
              </p>
              {#if copy.returnReason}
                <p class="mt-1 text-sm text-foreground">{copy.returnReason}</p>
              {/if}
              <ul class="mt-2 grid gap-1">
                {#each copy.evidence as evidence (evidence.kind)}
                  <li class="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <span class="truncate text-foreground">{evidence.file.fileName}</span>
                    <Button href={evidence.file.href} size="sm" variant="ghost">
                      Download
                    </Button>
                  </li>
                {/each}
              </ul>
            </li>
          {/each}
        </ul>
      </CardContent>
    </Card>
  {/if}

  {#if canSubmit}
    <form
      action="?/submit"
      class="grid gap-6"
      enctype="multipart/form-data"
      method="POST"
      use:enhance={enhanceSubmit}
    >
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">1. Choose the company</CardTitle>
          <CardDescription>
            Use a Catalyst offer when you accepted one. Use the outside company
            fields only when the company has no Catalyst posting.
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          <Field.Set>
            <Field.Legend>Placement route</Field.Legend>
            <RadioGroup
              bind:value={route}
              class="grid gap-3 sm:grid-cols-2"
              name="route"
            >
              <Label
                class={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3",
                  route === "portal" && "border-primary bg-primary-soft",
                  !acceptedOffer && "cursor-not-allowed opacity-60"
                )}
                for="route-portal"
              >
                <RadioGroupItem
                  class="mt-1"
                  disabled={!acceptedOffer}
                  id="route-portal"
                  value="portal"
                />
                <span class="grid gap-0.5">
                  <span class="text-sm font-semibold text-foreground">
                    Catalyst offer
                  </span>
                  <span class="text-[13px] leading-5 text-muted-foreground">
                    {#if acceptedOffer}
                      {acceptedOffer.companyName} · {acceptedOffer.postingTitle}
                    {:else}
                      No accepted offer yet. Accept an offer first, or choose an
                      outside company.
                    {/if}
                  </span>
                </span>
              </Label>

              <Label
                class={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3",
                  route === "outside" && "border-primary bg-primary-soft"
                )}
                for="route-outside"
              >
                <RadioGroupItem
                  class="mt-1"
                  id="route-outside"
                  value="outside"
                />
                <span class="grid gap-0.5">
                  <span class="text-sm font-semibold text-foreground">
                    Outside company
                  </span>
                  <span class="text-[13px] leading-5 text-muted-foreground">
                    The company needs no Catalyst account. Enter its name and
                    address.
                  </span>
                </span>
              </Label>
            </RadioGroup>
            {#if errorFor("route")}
              <Field.Error>{errorFor("route")}</Field.Error>
            {/if}
          </Field.Set>

          {#if route === "outside"}
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="grid gap-1.5">
                <Label for="outside-name">Outside company name</Label>
                <Input
                  aria-describedby={errorFor("outsideCompanyName")
                    ? "outside-name-error"
                    : undefined}
                  aria-invalid={errorFor("outsideCompanyName")
                    ? "true"
                    : undefined}
                  bind:value={outsideCompanyName}
                  id="outside-name"
                  name="outsideCompanyName"
                />
                {#if errorFor("outsideCompanyName")}
                  <p
                    class="text-[13px] font-medium text-destructive"
                    id="outside-name-error"
                    role="alert"
                  >
                    {errorFor("outsideCompanyName")}
                  </p>
                {/if}
              </div>
              <div class="grid gap-1.5">
                <Label for="outside-address">Outside company address</Label>
                <Input
                  aria-describedby={errorFor("outsideCompanyAddress")
                    ? "outside-address-error"
                    : undefined}
                  aria-invalid={errorFor("outsideCompanyAddress")
                    ? "true"
                    : undefined}
                  bind:value={outsideCompanyAddress}
                  id="outside-address"
                  name="outsideCompanyAddress"
                />
                {#if errorFor("outsideCompanyAddress")}
                  <p
                    class="text-[13px] font-medium text-destructive"
                    id="outside-address-error"
                    role="alert"
                  >
                    {errorFor("outsideCompanyAddress")}
                  </p>
                {/if}
              </div>
            </div>
          {/if}
        </CardContent>
      </Card>

      <section aria-label="The three items">
        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">2. Add the three items</CardTitle>
            <CardDescription>
              One file for each item. The school keeps the signed and sealed paper
              copies. A download or a template is not a signature.
            </CardDescription>
          </CardHeader>
          <CardContent class="grid gap-6">
            {#if clearance?.state === "returned"}
              <Banner
                description={latest?.returnReason ?? "The adviser named an item to correct."}
                title="The adviser returned this copy"
                tone="error"
              />
            {/if}
            {#each clearanceDocumentRules as rule (rule.kind)}
              {@const template = templateFor(rule.templateKind)}
              <div class="grid gap-3 border-b border-border pb-6 last:border-0 last:pb-0">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="grid gap-0.5">
                    <p class="text-sm font-semibold text-foreground">
                      {rule.label}
                    </p>
                    <p class="text-[13px] leading-5 text-muted-foreground">
                      {rule.rule}
                    </p>
                  </div>
                  {#if template}
                    <Button href={template.file.href} size="sm" variant="outline">
                      <DownloadIcon class="size-4" aria-hidden="true" />
                      Open the template
                    </Button>
                  {:else}
                    <Button href="/student/templates" size="sm" variant="outline">
                      Read the forms
                    </Button>
                  {/if}
                </div>

                {#if rule.field === "companyAcceptance"}
                  <FileUpload
                    bind:value={companyAcceptance}
                    description="One PDF, up to 10 MB. The company representative signs this form."
                    error={errorFor("companyAcceptance")}
                    id="company-acceptance"
                    label="Company acceptance form file"
                    name="companyAcceptance"
                  />
                {:else if rule.field === "memorandum"}
                  <FileUpload
                    bind:value={memorandum}
                    description="One PDF, up to 10 MB. The signed MOA carries the attorney seal."
                    error={errorFor("memorandum")}
                    id="moa"
                    label="MOA file"
                    name="memorandum"
                  />
                {:else}
                  <FileUpload
                    bind:value={statementOfCoResponsibility}
                    description="One PDF, up to 10 MB. The signed SCR carries the attorney seal and the guardian permission."
                    error={errorFor("statementOfCoResponsibility")}
                    id="scr"
                    label="SCR file"
                    name="statementOfCoResponsibility"
                  />
                {/if}
              </div>
            {/each}
          </CardContent>
        </Card>
      </section>

      <FormActions>
        <p class="text-[13px] leading-5 text-muted-foreground sm:mr-auto sm:max-w-md">
          One send covers all three items. Valid files stay here if one field
          needs a correction.
        </p>
        <LoadingButton
          disabled={sending || unknown}
          loading={sending}
          loadingLabel="Sending the folder..."
          type="submit"
        >
          <FolderUpIcon class="size-4" aria-hidden="true" />
          Send the full folder
        </LoadingButton>
      </FormActions>
    </form>
  {:else if clearance?.state === "cleared"}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Next step</CardTitle>
        <CardDescription>
          Keep private notes during the week, then report each week for the
          supervisor signature.
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-wrap gap-2">
        <Button href="/student/war">Open weekly reports</Button>
        <Button href="/student/journal" variant="outline">Open the journal</Button>
      </CardContent>
    </Card>
  {/if}
</div>

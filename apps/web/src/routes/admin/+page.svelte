<script lang="ts">
  import type { NotificationRow } from "@catalyst-v2/core/notifications"
  import type { AdminHomeCard, AdminQueueCounts, AdminTerm } from "@catalyst-v2/core/reporting"
  import BriefcaseIcon from "@lucide/svelte/icons/briefcase"
  import BuildingIcon from "@lucide/svelte/icons/building"
  import HistoryIcon from "@lucide/svelte/icons/history"
  import InboxIcon from "@lucide/svelte/icons/inbox"
  import MailExclamationIcon from "@lucide/svelte/icons/mail-exclamation-point"
  import ShieldCheckIcon from "@lucide/svelte/icons/shield-check"
  import { tick, untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js"
  import type {
    DataTableColumn,
    IconComponent,
    StatusTone,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js"
  import { formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts"
  import type { AdminSetupCheck } from "#lib/admin/home.ts"

  import { resendNoticeSchema } from "./schema.js"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.resendForm, {
      validators: zod4Client(resendNoticeSchema),
    })
  )
  const { form: resendData, enhance, submit } = superform

  let pending = $state<NotificationRow | null>(null)
  let dialogOpen = $state(false)

  const cardIcons: Record<AdminHomeCard["key"], IconComponent> = {
    "data-requests": InboxIcon,
    "failed-notices": MailExclamationIcon,
    "open-overrides": HistoryIcon,
    "pending-companies": BuildingIcon,
    "placements-near-end": BriefcaseIcon,
    "verification-cases": ShieldCheckIcon,
  }

  const cardHints: Record<AdminHomeCard["key"], string> = {
    "data-requests": "Due within 10 school days.",
    "failed-notices": "The email service refused the send.",
    "open-overrides": "Reasoned actions this term: end, reopen, suspend, deactivate.",
    "pending-companies": "Waiting for a decision.",
    "placements-near-end": "Ending in the next 14 days.",
    "verification-cases": "Submitted and waiting for an auditor.",
  }

  const cardTones: Record<AdminHomeCard["key"], StatusTone> = {
    "data-requests": "warning",
    "failed-notices": "danger",
    "open-overrides": "active",
    "pending-companies": "warning",
    "placements-near-end": "active",
    "verification-cases": "attention",
  }

  const counts: AdminQueueCounts = $derived(data.counts)
  const term: AdminTerm | null = $derived(data.term)
  const queuedChecks = $derived(
    counts.pendingCompanies +
      counts.verificationCases +
      counts.failedNotices +
      counts.dataRequests +
      counts.placementsNearEnd +
      counts.openOverrides
  )

  const termText = $derived(
    term
      ? `${term.code.toUpperCase()} · ${formatDate(term.startsAt)} to ${formatDate(term.endsAt)}`
      : "No term is active."
  )

  const checkLabels: Record<AdminSetupCheck["state"], string> = {
    blocked: "Blocked",
    done: "Done",
    open: "Open",
  }

  const checkTones: Record<AdminSetupCheck["state"], StatusTone> = {
    blocked: "danger",
    done: "success",
    open: "attention",
  }

  const blockedRoleLabel = (role: string) =>
    role === "auditor" ? "Company Auditor" : "OJT Adviser"

  const blockedWork = (row: (typeof data.blockedStaff)[number]) =>
    [
      row.courseIds.length > 0
        ? `${row.courseIds.length} ${row.courseIds.length === 1 ? "section course" : "section courses"}`
        : null,
      row.placementIds.length > 0
        ? `${row.placementIds.length} ${row.placementIds.length === 1 ? "live placement" : "live placements"}`
        : null,
      row.reviewRequestIds.length > 0
        ? `${row.reviewRequestIds.length} ${row.reviewRequestIds.length === 1 ? "review request" : "review requests"}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ")

  const noticeTones: Record<string, StatusTone> = {
    failed: "danger",
    queued: "warning",
    sent: "success",
  }
  const toneFor = (status: string) => noticeTones[status] ?? "neutral"

  const openResend = (row: NotificationRow) => {
    pending = row
    dialogOpen = true
  }

  // The resend form holds one hidden field. The store write must reach the
  // input before the submit reads the form data.
  const confirmResend = async () => {
    if (!pending) {
      return
    }
    $resendData.noticeId = pending.id
    await tick()
    submit()
  }

  const columns = (): DataTableColumn<NotificationRow>[] => [
    { cell: subjectCell, header: "Notice", key: "subject", sortable: true },
    {
      cell: recipientCell,
      header: "Recipient",
      key: "recipientEmail",
      sortable: true,
    },
    { cell: errorCell, header: "Error", key: "error" },
    { cell: timeCell, header: "Queued", key: "createdAt", sortable: true },
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]
</script>

{#snippet subjectCell(row: NotificationRow)}
  <div class="grid gap-0.5">
    <span class="text-sm font-semibold text-foreground">{row.subject}</span>
    <span class="text-[13px] text-muted-foreground">{row.template}</span>
  </div>
{/snippet}

{#snippet recipientCell(row: NotificationRow)}
  <span class="text-sm text-muted-foreground">{row.recipientEmail}</span>
{/snippet}

{#snippet errorCell(row: NotificationRow)}
  <div class="grid gap-0.5">
    <span class="text-sm text-foreground">{row.error ?? "No reason recorded"}</span>
    <StatusBadge label={formatStatus(row.status)} tone={toneFor(row.status)} />
  </div>
{/snippet}

{#snippet timeCell(row: NotificationRow)}
  <span class="text-muted-foreground tabular-nums">
    {formatDateTime(row.createdAt)}
  </span>
{/snippet}

{#snippet actionCell(row: NotificationRow)}
  <Button
    disabled={!data.canResend}
    onclick={() => openResend(row)}
    size="sm"
    type="button"
    variant="outline"
  >
    Resend
  </Button>
{/snippet}

{#snippet emptyNotices()}
  <EmptyState
    description="A notice appears here when the email service refuses a send."
    icon={MailExclamationIcon}
    title="No failed notice."
  />
{/snippet}

<div class="grid gap-6">
  <PageHeader
    description="The work that waits: the queues, the term, and the notices that did not send."
    title="Home"
  />

  <p class="sr-only" role="status">{form?.announce ?? ""}</p>

  {#if form?.notice}
    <Banner description={form.notice.text} tone={form.notice.tone} />
  {/if}

  <Card id="next-action">
    <CardHeader class="gap-1">
      <div class="flex flex-wrap items-center gap-2">
        <CardTitle>Next action</CardTitle>
        <StatusBadge label={data.nextAction.label} tone={data.nextAction.tone} />
      </div>
      <p class="text-[13px] text-muted-foreground">
        One step waits for you. The checks name the term and the access
        exceptions that the step comes from.
      </p>
    </CardHeader>
    <CardContent class="grid gap-4">
      <div class="grid gap-2">
        <h2 class="text-lg font-semibold text-foreground">
          {data.nextAction.title}
        </h2>
        <p class="text-sm text-foreground">{data.nextAction.description}</p>
      </div>

      {#if data.nextAction.retry}
        <div>
          <Button href="/admin" size="lg" variant="outline">Retry the read</Button>
        </div>
      {:else if data.nextAction.action}
        <div>
          <Button href={data.nextAction.action.href} size="lg">
            {data.nextAction.action.label}
          </Button>
        </div>
      {/if}

      {#if data.setupChecks.length > 0}
        <ul aria-label="Setup checks" class="grid gap-2 sm:grid-cols-2">
          {#each data.setupChecks as check (check.label)}
            <li>
              <a
                class="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-subtle px-3 py-2 text-sm text-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                href={check.href}
              >
                <span class="font-semibold">{check.label}</span>
                <span class="text-muted-foreground">{check.value}</span>
                <StatusBadge
                  label={checkLabels[check.state]}
                  tone={checkTones[check.state]}
                />
              </a>
            </li>
          {/each}
        </ul>
      {/if}

      {#if data.blockedStaff.length > 0}
        <div class="grid gap-2 rounded-lg border border-border bg-surface-subtle p-3">
          <h3 class="text-sm font-semibold text-foreground">
            Staff who cannot sign in
          </h3>
          <ul aria-label="Staff access exceptions" class="grid gap-1">
            {#each data.blockedStaff as row (row.userId)}
              <li class="text-sm text-foreground">
                {row.name} · {blockedRoleLabel(row.role)} · {blockedWork(row)}
              </li>
            {/each}
          </ul>
          <p class="text-[13px] text-muted-foreground">
            Reactivate the account or move the work. The new owner decides the
            review. The Admin makes no adviser or auditor decision.
          </p>
        </div>
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader class="gap-1">
      <CardTitle>Daily jobs</CardTitle>
      <p class="text-[13px] text-muted-foreground">
        Expire an offer that passed its deadline and deliver the queued notices.
        The screen holds no timer, so an outside schedule calls this action once
        a day.
      </p>
    </CardHeader>
    <CardContent>
      <form action="?/runJobs" method="POST" use:enhance>
        <Button type="submit" variant="outline">Run the daily jobs</Button>
      </form>
    </CardContent>
  </Card>

  <Card>
    <CardHeader class="gap-1">
      <div class="flex flex-wrap items-center gap-2">
        <CardTitle>Active term</CardTitle>
        {#if term}
          <StatusBadge label={formatStatus(term.state)} tone="active" />
        {/if}
      </div>
      <p class="text-[13px] text-muted-foreground">{termText}</p>
    </CardHeader>
    <CardContent class="flex flex-wrap items-center gap-3">
      <p class="text-sm text-foreground">
        {term ? term.name : "Open a term to accept new records."}
      </p>
      {#if term}
        <Button href={`/admin/terms/${term.id}`} size="sm" variant="outline">
          Open the term
        </Button>
      {:else}
        <Button href="/admin/terms/new" size="sm" variant="outline">
          Create a term
        </Button>
      {/if}
    </CardContent>
  </Card>

  <section aria-label="Queues" class="grid gap-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-lg font-semibold text-foreground">Queues</h2>
      <p class="text-[13px] text-muted-foreground">
        {queuedChecks} {queuedChecks === 1 ? "item waits" : "items wait"}.
        {data.unreadNotices} unread
        {data.unreadNotices === 1 ? " notice" : " notices"}.
      </p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {#each data.cards as card (card.key)}
        <SummaryCard
          hint={cardHints[card.key]}
          href={card.href}
          icon={cardIcons[card.key]}
          label={card.label}
          tone={cardTones[card.key]}
          value={card.value}
        />
      {/each}
    </div>
  </section>

  <section aria-label="Failed notices" class="grid gap-3" id="failed-notices">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-lg font-semibold text-foreground">Failed notices</h2>
        {#if data.noticeFilter === "failed"}
          <StatusBadge label="Filtered" tone="attention" />
        {/if}
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <p class="text-[13px] text-muted-foreground">
          {counts.failedNotices}
          {counts.failedNotices === 1
            ? " notice did not send."
            : " notices did not send."}
        </p>
        {#if data.noticeFilter === "failed"}
          <Button href="/admin" size="sm" variant="ghost">Clear the filter</Button>
        {/if}
      </div>
    </div>

    {#if data.failedNotices.length === 0}
      {@render emptyNotices()}
    {:else}
      <DataTable
        caption={`${data.failedNotices.length} failed ${data.failedNotices.length === 1 ? "notice" : "notices"} listed.`}
        columns={columns()}
        empty={emptyNotices}
        getRowId={(row) => row.id}
        rows={data.failedNotices}
      />
    {/if}
  </section>

  <form method="POST" action="?/resend" class="hidden" use:enhance>
    <input bind:value={$resendData.noticeId} name="noticeId" type="hidden" />
  </form>
</div>

<ConfirmDialog
  bind:open={dialogOpen}
  cancelLabel="Cancel"
  confirmLabel="Resend"
  description={`A resend sends a new copy to ${pending?.recipientEmail ?? "the recipient"}. The failed row stays for the record.`}
  onConfirm={confirmResend}
  reason="none"
  title="Resend the notice?"
/>

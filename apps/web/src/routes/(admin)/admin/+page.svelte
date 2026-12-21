<script lang="ts">
  import type { NotificationRow } from "@catalyst-v2/core/notifications"
  import type { AdminHomeCard, AdminQueueCounts, AdminTerm } from "@catalyst-v2/core/reporting"
  import BriefcaseIcon from "@lucide/svelte/icons/briefcase"
  import BuildingIcon from "@lucide/svelte/icons/building-2"
  import CalendarRangeIcon from "@lucide/svelte/icons/calendar-range"
  import HistoryIcon from "@lucide/svelte/icons/history"
  import InboxIcon from "@lucide/svelte/icons/inbox"
  import MailExclamationIcon from "@lucide/svelte/icons/mail-exclamation-point"
  import ShieldCheckIcon from "@lucide/svelte/icons/shield-check"
  import { createForm } from "@tanstack/svelte-form"
  import { createQuery } from "@tanstack/svelte-query"
  import { z } from "zod"

  import {
    ConfirmDialog,
    DataTable,
    EmptyState,
    LoadingButton,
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
  import { formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import type { AdminSetupCheck } from "#lib/admin/home.ts"

  import type { PageProps } from "./$types"
  import { postAdminAction } from "./admin-action-transport.js"
  import { adminHomeOptions } from "./home-query.js"
  import type { AdminHomeView } from "./home-view.js"

  let { data, form }: PageProps = $props()

  interface Notice extends Record<string, unknown> {
    text: string
    tone: "error" | "success"
  }

  interface ActionOutcome extends Record<string, unknown> {
    announce: string
    notice: Notice
  }

  const actionStateSchema = z.enum([
    "access",
    "courses",
    "ready",
    "roster",
    "term_absent",
    "term_planned",
    "unavailable",
  ])

  const statusToneSchema = z.enum([
    "success",
    "warning",
    "danger",
    "active",
    "neutral",
    "attention",
  ])

  const setupStateSchema = z.enum(["blocked", "done", "open"])

  const cardKeySchema = z.enum([
    "data-requests",
    "failed-notices",
    "open-overrides",
    "pending-companies",
    "placements-near-end",
    "verification-cases",
  ])

  const homeFromData: (value: PageProps["data"]) => AdminHomeView = (
    value
  ) => ({
    blockedStaff: value.blockedStaff,
    cards: value.cards.map((card) => ({
      ...card,
      key: cardKeySchema.parse(card.key),
    })),
    counts: value.counts,
    failedNotices: value.failedNotices,
    nextAction: {
      ...value.nextAction,
      state: actionStateSchema.parse(value.nextAction.state),
      tone: statusToneSchema.parse(value.nextAction.tone),
    },
    setupChecks: value.setupChecks.map((check) => ({
      ...check,
      state: setupStateSchema.parse(check.state),
    })),
    term: value.term,
    unreadNotices: value.unreadNotices,
  })

  const query = createQuery(() =>
    adminHomeOptions(data.scope, homeFromData(data))
  )

  const home: AdminHomeView = $derived(query.data ?? homeFromData(data))
  const counts: AdminQueueCounts = $derived(home.counts)
  const term: AdminTerm | null = $derived(home.term)

  let pending = $state<NotificationRow | null>(null)
  let dialogOpen = $state(false)
  let resending = $state(false)
  let feedback = $state<ActionOutcome | null>(null)
  let announcement = $state("")

  const shownNotice = $derived(
    feedback?.notice ?? (form && "notice" in form ? form.notice : null)
  )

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

  const blockedWork = (row: (typeof home.blockedStaff)[number]) =>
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

  const noticeTones = {
    failed: "danger",
    queued: "warning",
    sent: "success",
  } satisfies Record<"failed" | "queued" | "sent", StatusTone>

  const toneFor = (status: string) => {
    switch (status) {
      case "failed":
      case "queued":
      case "sent": {
        return noticeTones[status];
      }

      default: {
        return "neutral";
      }
    }
  }

  const isActionOutcome = (value: unknown): value is ActionOutcome => {
    if (typeof value !== "object" || value === null) {
      return false
    }

    if (!("announce" in value) || typeof value.announce !== "string") {
      return false
    }

    if (
      !("notice" in value) ||
      typeof value.notice !== "object" ||
      value.notice === null
    ) {
      return false
    }

    return (
      "text" in value.notice &&
      typeof value.notice.text === "string" &&
      "tone" in value.notice &&
      (value.notice.tone === "error" || value.notice.tone === "success")
    )
  }

  const showOutcome = (outcome: ActionOutcome) => {
    feedback = outcome
    announcement = outcome.announce
  }

  
  const jobsForm = createForm(() => ({
    defaultValues: {},
    onSubmit: async () => {
      const result = await postAdminAction<ActionOutcome>("runJobs", {})

      if (result.type === "success" && isActionOutcome(result.data)) {
        showOutcome(result.data)

        return
      }

      announcement = "The daily jobs did not finish. Try again."
    },
  }))

  const jobsRunning = jobsForm.useSelector((state) => state.isSubmitting)

  const resendForm = createForm(() => ({
    defaultValues: { noticeId: "" },
    onSubmit: async ({ value }) => {
      const result = await postAdminAction<ActionOutcome>("resend", {
        noticeId: value.noticeId,
      })

      resending = false

      if (result.type === "success" && isActionOutcome(result.data)) {
        showOutcome(result.data)
        dialogOpen = false
        pending = null

        return
      }

      announcement = "The notice was not sent. The email service refused it."
    },
  }))

  const openResend = (row: NotificationRow) => {
    pending = row
    resendForm.setFieldValue("noticeId", row.id)
    dialogOpen = true
  }

  
  const resendDescription = $derived.by(() => {
    if (pending === null) {
      return ""
    }

    const failure = (pending.error?.trim() || "No reason was recorded").replace(/[.!?]+$/u, "")

    return `Notice: ${pending.subject}. Recipient: ${pending.recipientEmail}. Last failure: ${failure}. A resend sends a new copy and keeps the failed row.`
  })

  const confirmResend = async () => {
    if (!pending || resending || !pending.id) {
      return false
    }

    resending = true
    await resendForm.handleSubmit()

    return true
  }

  const columns = () =>
    [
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
    ] satisfies DataTableColumn<NotificationRow>[]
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

<div class="grid gap-8">
  <PageHeader
    description="The work that waits: the queues, the term, and the notices that did not send."
    title="Home"
  />

  <ActionFeedback
    notice={shownNotice}
    title={shownNotice?.tone === "error" ? "Daily jobs failed" : "Daily jobs done"}
  />

  <section
    aria-labelledby="home-term"
    class="grid gap-4 rounded-xl border border-border bg-card p-4 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:p-5"
  >
    <div class="flex min-w-0 items-start gap-3">
      <span class="grid size-10 shrink-0 place-items-center rounded-lg bg-group-soft text-group-ink" aria-hidden="true">
        <CalendarRangeIcon class="size-5" />
      </span>
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="home-term" class="font-semibold text-foreground">
            {term ? term.name : "No active term"}
          </h2>
          {#if term}
            <StatusBadge label={formatStatus(term.state)} tone="active" />
          {/if}
        </div>
        <p class="text-sm text-muted-foreground">{termText}</p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button href="/admin/students/import" variant="outline">Import students</Button>
      <Button href={term ? `/admin/terms/${term.id}` : "/admin/terms/new"} variant="outline">
        {term ? "Open term" : "Create term"}
      </Button>
      <Button href="/admin/reports" variant="ghost">Open reports</Button>
    </div>
  </section>

  <section aria-labelledby="home-queues" class="grid gap-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="home-queues" class="text-xl font-semibold tracking-tight">Queues</h2>
      <p class="text-sm text-muted-foreground tabular-nums">
        {queuedChecks} {queuedChecks === 1 ? "item waits" : "items wait"}.
        {home.unreadNotices} unread
        {home.unreadNotices === 1 ? " notice" : " notices"}.
      </p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {#each home.cards as card (card.key)}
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

  <section
    id="next-action"
    aria-labelledby="next-action-title"
    class="grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-5"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="grid min-w-0 gap-1">
        <p class="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
          Next setup step
        </p>
        <h2 id="next-action-title" class="text-xl font-semibold tracking-tight text-foreground">
          {home.nextAction.title}
        </h2>
        <p class="max-w-[70ch] text-sm leading-6 text-foreground">
          {home.nextAction.description}
        </p>
      </div>
      <StatusBadge label={home.nextAction.label} tone={home.nextAction.tone} />
    </div>

    {#if home.nextAction.retry}
      <div>
        <Button href="/admin" size="lg" variant="outline">Retry the read</Button>
      </div>
    {:else if home.nextAction.action}
      <div>
        <Button href={home.nextAction.action.href} size="lg">
          {home.nextAction.action.label}
        </Button>
      </div>
    {/if}

    {#if home.setupChecks.length > 0}
      <ul aria-label="Setup checks" class="grid overflow-hidden rounded-lg border border-border sm:grid-cols-2">
        {#each home.setupChecks as check, index (check.label)}
          <li
            class={[
              "border-border",
              index > 0 && "border-t",
              index % 2 === 1 && "sm:border-s",
              index >= 2 && "sm:border-t",
              index < 2 && "sm:border-t-0",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <a
              class="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2.5 text-sm text-foreground underline-offset-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              href={check.href}
            >
              <span class="font-semibold">{check.label}</span>
              <span class="min-w-0 flex-1 text-muted-foreground">{check.value}</span>
              <StatusBadge
                label={checkLabels[check.state]}
                tone={checkTones[check.state]}
              />
            </a>
          </li>
        {/each}
      </ul>
    {/if}

    {#if home.blockedStaff.length > 0}
      <div class="grid gap-2 rounded-lg border border-warning/30 bg-warning-soft p-3">
        <h3 class="text-sm font-semibold text-warning-ink">
          Staff who cannot sign in
        </h3>
        <ul aria-label="Staff access exceptions" class="grid gap-1">
          {#each home.blockedStaff as row (row.userId)}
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
  </section>

  <section aria-labelledby="home-notices" class="grid gap-3" id="failed-notices">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="home-notices" class="text-xl font-semibold tracking-tight">Failed notices</h2>
        {#if data.noticeFilter === "failed"}
          <StatusBadge label="Filtered" tone="attention" />
        {/if}
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <p class="text-sm text-muted-foreground">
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

    {#if home.failedNotices.length === 0}
      {@render emptyNotices()}
    {:else}
      <DataTable
        caption={`${home.failedNotices.length} failed ${home.failedNotices.length === 1 ? "notice" : "notices"} listed.`}
        captionHidden
        columns={columns()}
        empty={emptyNotices}
        getRowId={(row) => row.id}
        rows={home.failedNotices}
      />
    {/if}
  </section>

  <section
    aria-labelledby="home-jobs"
    class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
  >
    <div class="min-w-0">
      <h2 id="home-jobs" class="font-semibold text-foreground">Daily jobs</h2>
      <p class="text-sm text-muted-foreground">
        Expire an offer that passed its deadline and deliver the queued notices.
        The schedule runs outside this screen.
      </p>
    </div>
    <form
      action="?/runJobs"
      method="post"
      onsubmit={(event) => {
        event.preventDefault();
        if (!jobsRunning.current) {
          void jobsForm.handleSubmit();
        }
      }}
    >
      <LoadingButton
        disabled={jobsRunning.current}
        loading={jobsRunning.current}
        loadingLabel="Running the daily jobs"
        type="submit"
        variant="outline"
      >
        Run the daily jobs
      </LoadingButton>
    </form>
  </section>
</div>

<div class="sr-only" role="status">{announcement}</div>

<form
  action="?/resend"
  class="hidden"
  method="post"
  onsubmit={(event) => {
    event.preventDefault();
    if (!resending) {
      void resendForm.handleSubmit();
    }
  }}
>
  <resendForm.Field name="noticeId">
    {#snippet children(field)}
      <input name={field.name} type="hidden" value={field.state.value} />
    {/snippet}
  </resendForm.Field>
</form>

<ConfirmDialog
  bind:open={dialogOpen}
  cancelLabel="Cancel"
  confirmLabel={resending ? "Resending the notice" : "Resend"}
  description={resendDescription}
  onConfirm={confirmResend}
  title="Resend the notice?"
/>

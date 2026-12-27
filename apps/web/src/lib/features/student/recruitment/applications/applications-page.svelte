<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { invalidateAll } from "$app/navigation";

	import {
		actionDataOf,
		actionDidSucceed,
		actionErrorOf,
		actionFieldErrorsOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import { cn } from "#lib/utils.js";

	import type { StudentApplicationDraft } from "@catalyst-v2/core/applications";

	import { formatPhilippineDateTime } from "#lib/features/student/recruitment/shared/format.ts";
	import type { ApplicationTab, ApplicationsPageData } from "./types.ts";
	import {
		applicationStatusLabel,
		applicationStatusTone,
		applicationTabHref,
		applicationTabOptions,
		filterApplicationsByTab,
		interviewModeLabel,
		interviewStateLabel,
		isApproachingInterview
	} from "./view.ts";
	import WithdrawDialog from "./withdraw-dialog.svelte";

	interface Props {
		data: ApplicationsPageData;
	}

	let { data }: Props = $props();

	const drafts = $derived(data.kind === "ready" ? data.drafts : []);
	let discardOpen = $state(false);
	let discardTarget = $state<StudentApplicationDraft | null>(null);
	let discardBusy = $state(false);
	let discardError = $state<string | null>(null);

	const nowMs = Date.now();

	const tabCount = (tab: ApplicationTab) => {
		if (tab === "drafts") {
			return drafts.length;
		}

		return data.kind === "ready" ? data.counts[tab] : 0;
	};

	const emptyCopy = (tab: string) => {
		if (tab === "drafts") {
			return {
				actionLabel: "Explore internships",
				description: "Start an application from an open internship. Drafts stay private to your account.",
				href: "/student/postings",
				title: "No saved drafts"
			};
		}

		if (tab === "active") {
			return {
				actionLabel: "View all applications",
				description: "Submitted applications and open offers appear here.",
				href: "/student/applications",
				title: "No active applications"
			};
		}

		if (tab === "interviews") {
			return {
				actionLabel: "View all applications",
				description: "When an employer schedules an interview it appears here.",
				href: "/student/applications",
				title: "No interviews scheduled"
			};
		}

		if (tab === "offers") {
			return {
				actionLabel: "View all applications",
				description: "Pending offers appear here with their response deadline.",
				href: "/student/applications",
				title: "No offers waiting"
			};
		}

		if (tab === "history") {
			return {
				actionLabel: "View all applications",
				description: "Rejected, withdrawn, closed and accepted applications stay here.",
				href: "/student/applications",
				title: "No application history yet"
			};
		}

		return {
			actionLabel: "Explore internships",
			description: "Apply to an open internship to track progress, interviews and offers here.",
			href: "/student/postings",
			title: "No submitted applications"
		};
	};

	const beginDiscard = (draft: StudentApplicationDraft) => {
		discardTarget = draft;
		discardError = null;
		discardOpen = true;
	};

	const confirmDiscard = async () => {
		if (discardTarget === null) {
			return;
		}

		discardBusy = true;
		discardError = null;
		const formData = new FormData();
		formData.set("postingId", discardTarget.postingSlug);

		const response = await fetch(`${window.location.pathname}?/discardDraft`, {
			method: "POST",
			body: formData,
			headers: { "x-sveltekit-action": "true" }
		});

		const rawPayload: unknown = await response.json().catch(() => null);
		const payload = isActionRecord(rawPayload) ? rawPayload : undefined;
		const actionData = actionDataOf(payload);
		const failed = !response.ok || !actionDidSucceed(payload);

		if (failed) {
			discardBusy = false;
			const fieldErrors = actionFieldErrorsOf(actionData);
			discardError =
				actionErrorOf(actionData) ??
				Object.values(fieldErrors)[0] ??
				"Could not discard the draft. Try again.";

			return;
		}

		const {companyName} = discardTarget;
		const role = discardTarget.postingTitle;
		discardBusy = false;
		discardOpen = false;
		discardTarget = null;
		await invalidateAll();
		actionToast({
			text: `${companyName} — ${role}. The saved draft was removed.`,
			title: "Draft discarded",
			tone: "success"
		});
	};

	const readyItems = $derived(
		data.kind === "ready" ? data.items : []
	);

	const filteredItems = $derived(filterApplicationsByTab(readyItems, data.tab));
	const empty = $derived(emptyCopy(data.tab));
</script>

<div class="flex flex-col gap-5">
	<PageHeader
		title="My applications"
		description="Track every attempt, interview, offer and next step. Drafts stay private to your account."
	>
		<Button href="/student/postings" variant="outline">
			<HugeiconsIcon icon={Briefcase01Icon} data-icon="inline-start" aria-hidden="true" />
			Explore internships
		</Button>
	</PageHeader>

	<nav aria-label="Application views" class="flex max-w-full flex-wrap items-center gap-1 border-b border-border">
		{#each applicationTabOptions as tab (tab.value)}
			<a
				href={resolve(toAppPath(applicationTabHref(tab.value)))}
				aria-current={data.tab === tab.value ? "page" : undefined}
				class={cn(
					"-mb-px inline-flex h-10 items-center gap-1.5 border-b-2 px-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
					data.tab === tab.value
						? "border-primary font-semibold text-foreground"
						: "border-transparent text-muted-foreground hover:text-foreground"
				)}
			>
				<span>{tab.label}</span>
				<span class="font-mono text-xs text-muted-foreground">
					{tabCount(tab.value)}
				</span>
			</a>
		{/each}
	</nav>

	{#if data.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your applications"
			description={data.message}
			href={applicationTabHref(data.tab)}
			actionLabel="Try again"
		/>
	{:else if data.tab === "drafts"}
		{#if drafts.length === 0}
			<FeedbackState
				kind="empty"
				title={empty.title}
				description={empty.description}
				href={empty.href}
				actionLabel={empty.actionLabel}
			/>
		{:else}
			<ul class="flex flex-col gap-3">
				{#each drafts as draft (draft.postingSlug)}
					<li class="rounded-xl border border-border bg-card p-4">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="min-w-0 flex-1">
								<p class="text-xs font-medium text-muted-foreground">{draft.companyName}</p>
								<h2 class="mt-0.5 text-[17px] leading-snug font-semibold text-foreground">
									{draft.postingTitle}
								</h2>
								<p class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
									<span>Step {draft.step} of 3</span>
									<span aria-hidden="true">·</span>
									<span>Saved {formatStudentDateTime(draft.updatedAt)}</span>
								</p>
							</div>
							<StatusBadge label="Draft" tone="neutral" />
						</div>
						{#if draft.coverNote.trim().length > 0}
							<p class="mt-3 line-clamp-2 text-sm leading-5 text-muted-foreground">
								{draft.coverNote.trim()}
							</p>
						{/if}
						<div class="mt-4 flex flex-wrap items-center gap-2">
							<Button
								href={`/student/postings/${draft.postingSlug}/apply?step=${draft.step}`}
								size="sm"
								class="min-h-9"
							>
								Continue application
								<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								class="min-h-9"
								onclick={() => beginDiscard(draft)}
							>
								Discard draft
							</Button>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	{:else if filteredItems.length === 0}
		<FeedbackState
			kind="empty"
			title={empty.title}
			description={empty.description}
			href={empty.href}
			actionLabel={empty.actionLabel}
		/>
	{:else}
		<ul class="flex flex-col gap-3">
			{#each filteredItems as item (item.applicationId)}
				{@const approaching = isApproachingInterview(item.interview, nowMs)}
				{@const pendingOffer = item.pendingOfferId !== null}
				<li
					class={cn(
						"rounded-xl border p-4",
						pendingOffer
							? "border-state-warning-ink/40 bg-card"
							: approaching
								? "border-state-info-ink/40 bg-card"
								: "border-border bg-card"
					)}
				>
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0 flex-1">
							<p class="text-xs font-medium text-muted-foreground">{item.companyName}</p>
							<h2 class="mt-0.5 text-[17px] leading-snug font-semibold text-foreground">
								{item.postingTitle}
							</h2>
							<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
								<span>{item.programCode}</span>
								<span aria-hidden="true">·</span>
								<span>Year {item.yearLevel}</span>
								<span aria-hidden="true">·</span>
								<span>{item.location}</span>
							</p>
							<p class="mt-1 text-xs text-muted-foreground">
								Attempt {item.attemptNumber} · Submitted {formatStudentDateTime(item.submittedAt)}
							</p>
						</div>
						<div class="flex flex-col items-start gap-1.5 sm:items-end">
							<StatusBadge
								label={applicationStatusLabel(item.status)}
								tone={applicationStatusTone(item.status)}
							/>
							{#if pendingOffer}
								<span class="text-xs font-semibold text-state-warning-ink">
									Offer waiting for your response
								</span>
							{/if}
							{#if item.interview !== null}
								<span class="inline-flex items-center gap-1 text-xs font-medium text-foreground">
									<HugeiconsIcon icon={Calendar03Icon} class="size-3.5" aria-hidden="true" />
									Interview scheduled
									{#if approaching}
										<StatusBadge label="Approaching" tone="attention" />
									{/if}
								</span>
							{/if}
						</div>
					</div>

					<dl class="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-border bg-background p-3 text-sm sm:grid-cols-3">
						<div>
							<dt class="text-xs text-muted-foreground">Next actor</dt>
							<dd class="mt-0.5 font-medium text-foreground">{item.nextActor}</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Response deadline</dt>
							<dd class="mt-0.5 font-medium text-foreground">
								{item.pendingOfferId !== null
									? formatPhilippineDateTime(item.offerDeadline)
									: "No open deadline"}
							</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">
								{item.interview !== null ? "Interview" : "Reapplication"}
							</dt>
							<dd class="mt-0.5 font-medium text-foreground">
								{#if item.interview !== null}
									{interviewModeLabel(item.interview.mode)} · {formatPhilippineDateTime(item.interview.scheduledAt)} · {interviewStateLabel(item.interview)}
								{:else if item.reapply.allowed}
									{item.reapply.reason}
								{:else if item.status === "rejected" || item.status === "withdrawn"}
									{item.reapply.reason}
								{:else}
									Not available yet
								{/if}
							</dd>
						</div>
					</dl>

					<div class="mt-4 flex flex-wrap items-center gap-2">
						{#if item.pendingOfferId !== null}
							<Button href={`/student/offers/${item.pendingOfferId}`} size="sm" class="min-h-9">
								Respond to offer
							</Button>
						{/if}
						<Button
							href={`/student/applications/${item.applicationId}`}
							variant={item.pendingOfferId === null ? "default" : "outline"}
							size="sm"
							class="min-h-9"
						>
							View application
						</Button>
						{#if item.pendingOfferId !== null}
							<Button
								href={`/student/offers/compare?offers=${item.pendingOfferId}`}
								variant="outline"
								size="sm"
								class="min-h-9"
							>
								Compare offers
							</Button>
						{/if}
						{#if item.canWithdraw}
							<WithdrawDialog
								action="?/withdraw"
								applicationId={item.applicationId}
								companyName={item.companyName}
								role={item.postingTitle}
							/>
						{/if}
						{#if item.reapply.allowed && item.reapply.href}
							<Button href={item.reapply.href} variant="outline" size="sm" class="min-h-9">
								{item.reapply.label}
							</Button>
						{/if}
					</div>
					{#if !item.reapply.allowed && (item.status === "rejected" || item.status === "withdrawn") && item.reapply.reason.length > 0}
						<p class="mt-2 text-xs text-muted-foreground">{item.reapply.reason}</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<AlertDialog.Root bind:open={discardOpen}>
	<AlertDialog.Content class="max-w-md">
		<AlertDialog.Header>
			<AlertDialog.Title>Discard this draft?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if discardTarget}
					The saved step, message and document choices for {discardTarget.companyName} — {discardTarget.postingTitle} are removed. Uploaded files stay in your library.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#if discardError}
			<p class="px-6 text-sm text-destructive" role="alert">{discardError}</p>
		{/if}
		<AlertDialog.Footer>
			<AlertDialog.Cancel disabled={discardBusy}>Keep draft</AlertDialog.Cancel>
			<AlertDialog.Action variant="destructive" disabled={discardBusy} aria-busy={discardBusy} onclick={confirmDiscard}>
				{discardBusy ? "Discarding draft…" : "Discard draft"}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

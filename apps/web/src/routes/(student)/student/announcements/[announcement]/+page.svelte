<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { enhance } from "$app/forms";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.js";
	import AnnouncementAttachments from "#lib/features/student/announcements/announcement-attachments.svelte";
	import {
		announcementAudienceLabel,
		announcementAuthorRoleLabel,
		announcementAvailabilityLabel,
	} from "#lib/features/student/announcements/display.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";
	import { cn } from "#lib/utils.js";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let ackBusy = $state(false);
	let readForm = $state<HTMLFormElement | null>(null);
	let requestedReadSlug = $state<string | null>(null);

	const announcement = $derived(
		data.result.kind === "ready" ? data.result.value : null
	);

	const actionForm = $derived(form);

	const actionError = $derived(actionForm?.error ?? null);

	const acknowledgmentSuccess = $derived.by(() => {
		if (actionForm?.title === undefined) {
			return null;
		}

		if (actionForm.acknowledgedAt) {
			return `Acknowledged ${actionForm.title} on ${formatStudentDateTime(actionForm.acknowledgedAt)}.`;
		}

		return `Acknowledged ${actionForm.title}.`;
	});

	const canAcknowledge = $derived(
		announcement !== null &&
			announcement.availability === "active" &&
			announcement.requiresAcknowledgment &&
			announcement.acknowledgedAt === null
	);

	$effect(() => {
		if (
			readForm !== null &&
			announcement !== null &&
			announcement.readAt === null &&
			requestedReadSlug !== announcement.slug
		) {
			requestedReadSlug = announcement.slug;
			readForm.requestSubmit();
		}
	});
</script>

<svelte:head>
	<title>{announcement?.title ?? "Announcement"} · Student · Catalyst</title>
</svelte:head>

<form
	bind:this={readForm}
	method="POST"
	action="?/read"
	hidden
	use:enhance={() => async ({ update }) => {
		await update({ reset: false });
	}}
></form>

<div class="flex flex-col gap-6">
	{#if data.result.kind === "error"}
		<PageHeader title="Announcement" description="Read the notice.">
			<Button href="/student/announcements" variant="outline" class="min-h-11">
				<HugeiconsIcon
					icon={ArrowLeft01Icon}
					class="size-4"
					aria-hidden="true"
				/>
				Back to announcements
			</Button>
		</PageHeader>
		<FeedbackState
			kind="error"
			title="We could not load this announcement"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if announcement}
		<PageHeader
			title={announcement.title}
			description={`${announcementAudienceLabel(announcement.filterAudience)} · ${announcement.authorName} (${announcementAuthorRoleLabel(announcement.authorRole)})`}
		>
			<Button href="/student/announcements" variant="outline" class="min-h-11">
				<HugeiconsIcon
					icon={ArrowLeft01Icon}
					class="size-4"
					aria-hidden="true"
				/>
				Back to announcements
			</Button>
			{#if announcement.filterAudience === "adviser" && announcement.availability === "active"}
			<a
				href={resolve(toAppPath(`/student/requests/new?announcement=${encodeURIComponent(announcement.slug)}`))}
				class={cn(buttonVariants(), "min-h-11")}
			>
				<HugeiconsIcon
					icon={HelpCircleIcon}
					class="size-4"
					aria-hidden="true"
				/>
				Ask a question
			</a>
			{/if}
		</PageHeader>

		<article
			class="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:p-5"
		>
			<dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
				<div class="min-w-0">
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						Author
					</dt>
					<dd class="mt-1 text-sm font-medium break-words">
						{announcement.authorName}
					</dd>
					<dd class="text-xs text-muted-foreground break-words">
						{announcementAuthorRoleLabel(announcement.authorRole)}
					</dd>
				</div>
				<div class="min-w-0">
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						Audience
					</dt>
					<dd class="mt-1 text-sm font-medium break-words">
						{announcement.scopeLabel}
					</dd>
				</div>
				<div class="min-w-0">
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						Published
					</dt>
					<dd class="mt-1 text-sm font-medium">
						{formatStudentDateTime(announcement.publishAt)}
					</dd>
				</div>
				{#if announcement.availability === "active" && announcement.expiresAt}
					<div class="min-w-0">
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Expires
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{formatStudentDateTime(announcement.expiresAt)}
						</dd>
					</div>
				{/if}
				{#if announcement.archivedAt}
					<div class="min-w-0">
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Archived
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{formatStudentDateTime(announcement.archivedAt)}
						</dd>
					</div>
				{/if}
				{#if announcement.availability === "expired" && announcement.expiresAt}
					<div class="min-w-0">
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Expired
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{formatStudentDateTime(announcement.expiresAt)}
						</dd>
					</div>
				{/if}
			</dl>

			<div
				class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-4"
			>
				<StatusBadge
					label={announcement.readAt === null ? "Unread" : "Read"}
					tone={announcement.readAt === null ? "neutral" : "success"}
				/>
				{#if announcement.requiresAcknowledgment}
					<StatusBadge
						label={announcement.acknowledgedAt === null
							? "Acknowledgment required"
							: "Acknowledged"}
						tone={announcement.acknowledgedAt === null
							? "attention"
							: "success"}
					/>
				{/if}
				{#if announcement.readAt !== null}
					<span class="text-xs text-muted-foreground break-words">
						Read {formatStudentDateTime(announcement.readAt)}
					</span>
				{/if}
				{#if announcement.requiresAcknowledgment && announcement.acknowledgedAt !== null}
					<span class="text-xs text-muted-foreground break-words">
						Acknowledged {formatStudentDateTime(announcement.acknowledgedAt)}
					</span>
				{/if}
			</div>

			{#if announcement.availability !== "active"}
				<div class="flex flex-wrap items-center gap-2">
					<StatusBadge
						label={announcementAvailabilityLabel(announcement.availability)}
						tone={announcement.availability === "expired"
							? "neutral"
							: "attention"}
					/>
					{#if announcement.archiveReason}
						<p class="text-sm text-muted-foreground break-words">
							{announcement.archiveReason}
						</p>
					{/if}
				</div>
			{/if}

			<div
				class="border-t border-border pt-4 text-sm leading-6 break-words whitespace-pre-line"
			>
				{announcement.body}
			</div>
		</article>

		{#if actionForm?.readError}
			<Alert.Root variant="destructive">
				<Alert.Title>We could not mark this notice as read</Alert.Title>
				<Alert.Description>{actionForm.readError}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if canAcknowledge}
			<section
				class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
				aria-labelledby="announcement-acknowledge-heading"
			>
				<div>
					<h2
						id="announcement-acknowledge-heading"
						class="text-lg font-semibold text-foreground"
					>
						Acknowledge this notice
					</h2>
					<p class="mt-0.5 max-w-2xl text-sm text-muted-foreground">
						Confirm that you read this notice. The school records the
						acknowledgment time.
					</p>
				</div>

				{#if actionError}
					<Alert.Root variant="destructive">
						<Alert.Title>We could not acknowledge the notice</Alert.Title>
						<Alert.Description>{actionError}</Alert.Description>
					</Alert.Root>
				{/if}

				<form
					method="POST"
					action="?/acknowledge"
					novalidate
					use:enhance={() => {
						ackBusy = true;

						return async ({ update }) => {
							try {
								await update({ reset: false });
							} finally {
								ackBusy = false;
							}
						};
					}}
				>
					<Button
						type="submit"
						class="min-h-11 w-full sm:w-auto"
						disabled={ackBusy}
						aria-busy={ackBusy}
					>
						{ackBusy ? "Acknowledging notice…" : "Acknowledge notice"}
					</Button>
				</form>
			</section>
		{:else if acknowledgmentSuccess}
			<Alert.Root role="status">
				<Alert.Title>Notice acknowledged</Alert.Title>
				<Alert.Description>{acknowledgmentSuccess}</Alert.Description>
			</Alert.Root>
		{:else if actionError}
			<Alert.Root variant="destructive">
				<Alert.Title>We could not acknowledge the notice</Alert.Title>
				<Alert.Description>{actionError}</Alert.Description>
			</Alert.Root>
		{/if}

		<AnnouncementAttachments
			announcementSlug={announcement.slug}
			attachments={announcement.attachments}
		/>
	{/if}
</div>

<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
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

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const announcement = $derived(
		data.result.kind === "ready" ? data.result.value : null
	);
</script>

<svelte:head>
	<title>{announcement?.title ?? "Announcement"} · Student · Catalyst</title>
</svelte:head>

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
			<a
				href={`/student/requests/new?announcement=${encodeURIComponent(announcement.slug)}`}
				class={cn(buttonVariants(), "min-h-11")}
			>
				<HugeiconsIcon
					icon={HelpCircleIcon}
					class="size-4"
					aria-hidden="true"
				/>
				Ask a question
			</a>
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

			{#if announcement.availability !== "active"}
				<div class="flex flex-wrap items-center gap-2">
					<StatusBadge
						label={announcementAvailabilityLabel(announcement.availability)}
						tone={announcement.availability === "expired" ? "neutral" : "attention"}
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

		<AnnouncementAttachments
			announcementSlug={announcement.slug}
			attachments={announcement.attachments}
		/>
	{/if}
</div>

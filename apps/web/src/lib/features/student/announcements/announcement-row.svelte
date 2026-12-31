<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import { announcementAvailabilityLabel } from "./display.ts";
	import type { AnnouncementItemView } from "./types.ts";

	interface Props {
		item: AnnouncementItemView;
		showArchiveState?: boolean;
	}

	let { item, showArchiveState = false }: Props = $props();

	const detailHref = $derived(
		`/student/announcements/${encodeURIComponent(item.slug)}`
	);
</script>

<li class="flex flex-col gap-2 px-4 py-4">
	<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
		<time class="font-mono" datetime={item.publishAt}>
			{formatStudentDate(item.publishAt)}
		</time>
		<StatusBadge
			label={item.readAt === null ? "Unread" : "Read"}
			tone={item.readAt === null ? "neutral" : "success"}
		/>
		{#if item.requiresAcknowledgment}
			<StatusBadge
				label={item.acknowledgedAt === null
					? "Acknowledgment required"
					: "Acknowledged"}
				tone={item.acknowledgedAt === null ? "attention" : "success"}
			/>
		{/if}
		{#if showArchiveState}
			<StatusBadge
				label={announcementAvailabilityLabel(item.availability)}
				tone={item.availability === "expired" ? "neutral" : "attention"}
			/>
			{#if item.availability === "archived"}
				{#if item.archivedAt !== null}
					<time class="font-mono" datetime={item.archivedAt}>
						{formatStudentDate(item.archivedAt)}
					</time>
				{:else if item.expiresAt !== null}
					<time class="font-mono" datetime={item.expiresAt}>
						{formatStudentDate(item.expiresAt)}
					</time>
				{/if}
			{:else if item.expiresAt !== null}
				<time class="font-mono" datetime={item.expiresAt}>
					{formatStudentDate(item.expiresAt)}
				</time>
			{/if}
		{/if}
	</div>
	<h3 class="text-base leading-6 font-semibold break-words">
		<a
			href={resolve(toAppPath(detailHref))}
			data-sveltekit-preload-data="false"
			class="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
		>
			{item.title}
		</a>
	</h3>
	<p class="text-sm text-muted-foreground break-words">{item.excerpt}</p>
	<div
		class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground"
	>
		<span class="break-words">{item.authorName}</span>
		<span aria-hidden="true">·</span>
		<span class="break-words">{item.scopeLabel}</span>
		{#if item.attachments.length > 0}
			<span aria-hidden="true">·</span>
			<span>
				{item.attachments.length}
				{item.attachments.length === 1 ? "attachment" : "attachments"}
			</span>
		{/if}
	</div>
</li>

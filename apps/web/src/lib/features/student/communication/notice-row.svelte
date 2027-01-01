<script lang="ts">
	import { enhance } from "$app/forms";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";
	import { cn } from "#lib/utils.js";

	import type { StudentNoticeItemView } from "./types.ts";

	interface Props {
		notice: StudentNoticeItemView;
	}

	let { notice }: Props = $props();

	let busyOpen = $state(false);
	let busyRead = $state(false);
</script>

<li class="flex flex-col gap-2 px-4 py-3.5">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="flex min-w-0 items-start gap-2.5">
			<span
				class={cn(
					"mt-1.5 size-2 shrink-0 rounded-full",
					notice.isRead ? "bg-transparent" : "bg-primary"
				)}
				aria-hidden="true"
			></span>
			<div class="min-w-0">
				<p
					class={cn(
						"text-sm break-words text-foreground",
						notice.isRead ? "font-medium" : "font-semibold"
					)}
				>
					{notice.title}
				</p>
				<p class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
					<span>{notice.categoryLabel}</span>
					<span aria-hidden="true">·</span>
					<span>{formatStudentDateTime(notice.createdAt)}</span>
				</p>
			</div>
		</div>
		<StatusBadge
			label={notice.isRead ? "Read" : "Unread"}
			tone={notice.isRead ? "neutral" : "active"}
		/>
	</div>

	{#if notice.body.length > 0}
		<p class="text-sm leading-6 break-words whitespace-pre-wrap text-muted-foreground">
			{notice.body}
		</p>
	{/if}

	{#if !notice.recordAvailable}
		<p class="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
			This record is not available in the portal. The notice stays in your history.
		</p>
	{/if}

	{#if notice.recordHref !== null || !notice.isRead}
		<div class="flex flex-wrap items-center gap-2">
			{#if notice.recordHref !== null}
				<form
					method="POST"
					action="?/open"
					novalidate
					use:enhance={() => {
						busyOpen = true;
						return ({ update }) => {
							busyOpen = false;
							return update();
						};
					}}
				>
					<input type="hidden" name="noticeId" value={notice.id} />
					<Button
						type="submit"
						variant={notice.isRead ? "outline" : "default"}
						class="min-h-11"
						disabled={busyOpen}
						aria-busy={busyOpen}
					>
						{#if busyOpen}
							<Spinner data-icon="inline-start" aria-label="Opening record" />
							Opening…
						{:else}
							Open record
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								data-icon="inline-end"
								aria-hidden="true"
							/>
						{/if}
					</Button>
				</form>
			{/if}

			{#if !notice.isRead}
				<form
					method="POST"
					action="?/read"
					novalidate
					use:enhance={() => {
						busyRead = true;
						return ({ update }) => {
							busyRead = false;
							return update();
						};
					}}
				>
					<input type="hidden" name="noticeId" value={notice.id} />
					<Button
						type="submit"
						variant="outline"
						class="min-h-11"
						disabled={busyRead}
						aria-busy={busyRead}
					>
						{#if busyRead}
							<Spinner data-icon="inline-start" aria-label="Marking read" />
							Marking read…
						{:else}
							<HugeiconsIcon
								icon={CheckmarkCircle01Icon}
								data-icon="inline-start"
								aria-hidden="true"
							/>
							Mark read
						{/if}
					</Button>
				</form>
			{/if}
		</div>
	{/if}
</li>
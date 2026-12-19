<script lang="ts">
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";

	import { formatFileSize } from "./display.ts";
	import type { AnnouncementAttachmentView } from "./types.ts";

	interface Props {
		announcementSlug: string;
		attachments: AnnouncementAttachmentView[];
	}

	let { announcementSlug, attachments }: Props = $props();

	const hrefFor = (fileSlug: string) =>
		`/student/announcements/${encodeURIComponent(announcementSlug)}/files/${encodeURIComponent(fileSlug)}`;
</script>

{#if attachments.length > 0}
	<section
		class="flex flex-col gap-3"
		aria-labelledby="announcement-attachments-heading"
	>
		<h2 id="announcement-attachments-heading" class="text-lg font-semibold">
			Attachments
		</h2>
		<ul class="divide-y divide-border rounded-xl border border-border">
			{#each attachments as attachment (attachment.fileSlug)}
				<li
					class="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
				>
					<div class="min-w-0">
						<p class="text-sm font-medium break-words">
							{attachment.fileName}
						</p>
						<p class="font-mono text-xs text-muted-foreground">
							{formatFileSize(attachment.sizeBytes)}
						</p>
					</div>
					<Button
						href={hrefFor(attachment.fileSlug)}
						variant="outline"
						class="min-h-11 shrink-0"
						aria-label={`Download ${attachment.fileName}`}
					>
						<HugeiconsIcon
							icon={Download01Icon}
							class="size-4"
							aria-hidden="true"
						/>
						Download
					</Button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<script lang="ts">
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { LibraryFileRow } from "@catalyst-v2/core/documents";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import { formatBytes } from "#lib/features/student/account/profile/helpers.ts";

	interface Props {
		file: LibraryFileRow;
	}

	let { file }: Props = $props();

	const typeLabel = $derived.by(() => {
		if (file.mimeType === "application/pdf") {
			return "PDF";
		}

		if (file.mimeType === "image/png") {
			return "PNG";
		}

		if (file.mimeType === "image/jpeg") {
			return "JPEG";
		}

		return file.mimeType;
	});

	const statusLabel = $derived.by(() => {
		if (file.kind === "resume") {
			return "Current resume";
		}

		if (file.kind === "previous_resume") {
			return "Earlier version";
		}

		return "Supporting";
	});

	const statusTone = $derived(
		file.kind === "resume"
			? "success"
			: "neutral"
	);
</script>

<li class="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border px-3 py-3">
	<div class="min-w-0">
		<div class="flex flex-wrap items-center gap-2">
			<p class="font-medium break-words">{file.fileName}</p>
			<StatusBadge label={statusLabel} tone={statusTone} />
			{#if file.scanStatus === "pending"}
				<span class="text-xs text-muted-foreground">Scan pending</span>
			{:else if file.scanStatus === "infected"}
				<StatusBadge label="Blocked" tone="danger" />
			{/if}
		</div>
		<p class="mt-1 text-sm text-muted-foreground">
			{typeLabel} · {formatBytes(file.sizeBytes)} · Uploaded {formatStudentDateTime(file.createdAt)}
		</p>
	</div>
	{#if file.scanStatus === "infected"}
		<p class="text-xs text-state-danger-ink">This file is blocked and cannot be opened.</p>
	{:else}
		<div class="flex flex-wrap items-center gap-2">
			<Button
				href={`/student/documents/${file.id}/preview`}
				variant="outline"
				size="sm"
				target="_blank"
				rel="noopener"
			>
				<HugeiconsIcon icon={EyeIcon} data-icon="inline-start" aria-hidden="true" />
				Preview
			</Button>
			<Button href={`/student/files/${file.id}`} variant="outline" size="sm">
				<HugeiconsIcon icon={Download01Icon} data-icon="inline-start" aria-hidden="true" />
				Download
			</Button>
		</div>
	{/if}
</li>

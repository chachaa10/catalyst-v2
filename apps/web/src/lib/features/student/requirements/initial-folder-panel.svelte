<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { enhance } from "$app/forms";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";

	import {
		isTerminalRequirementStatus,
		priorFeedbackLabel,
		requirementStatusTone,
	} from "./display.ts";
	import type { InitialFolderView } from "./types.ts";

	interface Props {
		error?: string | null;
		folder: InitialFolderView;
		success?: string | null;
	}

	let { error = null, folder, success = null }: Props = $props();

	let busy = $state(false);

	const readOnly = $derived(
		folder.blockedReasons.some((reason) =>
			/\b(?:closed|read-only)\b/iu.test(reason)
		)
	);

	const allDone = $derived(
		folder.items.every((item) =>
			["approved", "submitted", "under_review"].includes(item.statusKey)
		)
	);
</script>

<div class="flex flex-col gap-4 px-4 py-4 sm:px-5">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="min-w-0">
			<h2 class="text-lg font-semibold text-foreground">Initial folder</h2>
			<p class="mt-0.5 max-w-2xl text-sm text-muted-foreground break-words">
				{folder.folderSummary}
			</p>
		</div>
		<p class="shrink-0 font-mono text-sm font-medium text-foreground">
			{folder.readyCount} / {folder.total} ready
		</p>
	</div>

	<ul class="grid gap-3 sm:grid-cols-3">
		{#each folder.items as item (item.kind)}
			<li class="min-w-0">
				{#if item.requirementSlug}
					<a
						href={resolve(toAppPath(`/student/requirements/${item.requirementSlug}`))}
						class="group flex min-h-11 flex-col gap-1.5 rounded-lg outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
					>
						<span class="flex items-start justify-between gap-2">
							<span class="text-sm font-medium break-words text-foreground">
								{item.label}
							</span>
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="mt-0.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
								aria-hidden="true"
							/>
						</span>
						<span>
							<StatusBadge
								label={item.statusLabel}
								tone={requirementStatusTone(item.statusKey)}
							/>
						</span>
						{#if item.feedback}
							<span class="text-xs break-words text-muted-foreground">
								{isTerminalRequirementStatus(item.statusKey)
									? `${priorFeedbackLabel(item.statusKey)}: ${item.feedback}`
									: item.feedback}
							</span>
						{/if}
					</a>
				{:else}
					<div class="flex min-h-11 flex-col gap-1.5">
						<span class="text-sm font-medium break-words text-foreground">
							{item.label}
						</span>
						<span>
							<StatusBadge
								label={item.statusLabel}
								tone={requirementStatusTone(item.statusKey)}
							/>
						</span>
					</div>
				{/if}
			</li>
		{/each}
	</ul>

	<Separator />

	{#if success}
		<Alert.Root role="status">
			<Alert.Title>Initial folder submitted</Alert.Title>
			<Alert.Description>{success}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if error}
		<Alert.Root variant="destructive">
			<Alert.Title>We could not submit the initial folder</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	<div class="flex flex-col gap-3">
		{#if folder.canSubmitFolder}
			<form
				method="POST"
				action="?/submitFolder"
				novalidate
				use:enhance={() => {
					busy = true;

					return async ({ update }) => {
						try {
							await update({ reset: false });
						} finally {
							busy = false;
						}
					};
				}}
			>
				<Button
					type="submit"
					class="min-h-11 w-full sm:w-auto"
					disabled={busy}
					aria-busy={busy}
				>
					{busy ? "Submitting folder…" : "Submit initial folder"}
				</Button>
			</form>
		{:else}
			<div class="flex flex-col gap-2">
				<Button type="button" class="min-h-11 w-full sm:w-auto" disabled>
					Submit initial folder
				</Button>
				{#if folder.blockedReasons.length > 0}
					<ul class="flex list-disc flex-col gap-1 ps-4 text-sm text-muted-foreground">
						{#each folder.blockedReasons as reason (reason)}
							<li class="break-words">{reason}</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
		{#if folder.canSubmitFolder}
			<p class="max-w-2xl text-sm text-muted-foreground">
				Submit the folder to send drafts and corrected files for adviser review.
				Approved and submitted files stay unchanged when another document is
				returned or corrected.
			</p>
		{:else if readOnly}
			<p class="max-w-2xl text-sm text-muted-foreground">
				This placement is closed. Initial folder records are read-only.
			</p>
		{:else if allDone}
			<p class="max-w-2xl text-sm text-muted-foreground">
				All initial documents are submitted or approved. No folder
				submission is needed.
			</p>
		{:else}
			<p class="max-w-2xl text-sm text-muted-foreground">
				You can submit the folder once every initial document is ready and no
				document needs a correction.
			</p>
		{/if}
	</div>
</div>

<script lang="ts">
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import type { TemplateItemView } from "./types.ts";

	interface Props {
		template: TemplateItemView;
	}

	let { template }: Props = $props();
</script>

<li class="flex flex-col gap-3 px-4 py-4 sm:px-5">
	<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
		<div class="min-w-0">
			<div class="flex flex-wrap items-center gap-2">
				<h3 class="text-base font-semibold break-words text-foreground">
					{template.label}
				</h3>
				<StatusBadge label={`Version ${template.version}`} tone="neutral" />
				{#if template.locked}
					<StatusBadge label="Locked" tone="warning" />
				{/if}
			</div>
			<p class="mt-1 text-xs break-words text-muted-foreground">
				{template.fileName}
			</p>
			<p class="mt-0.5 text-xs text-muted-foreground">
				Published {formatStudentDate(template.publishedAt)}
			</p>
		</div>

		{#if template.locked}
			<Button variant="outline" class="min-h-11 shrink-0" disabled>
				<HugeiconsIcon icon={LockIcon} class="size-4" aria-hidden="true" />
				Template locked
			</Button>
		{:else}
			<Button
				href={template.href}
				variant="outline"
				class="min-h-11 shrink-0"
				aria-label={`Download ${template.label} template`}
			>
				<HugeiconsIcon
					icon={Download01Icon}
					class="size-4"
					aria-hidden="true"
				/>
				Download template
			</Button>
		{/if}
	</div>

	{#if template.instructions}
		<p class="max-w-3xl text-sm leading-6 break-words whitespace-pre-line text-muted-foreground">
			{template.instructions}
		</p>
	{:else}
		<p class="text-sm text-muted-foreground">
			No extra instructions were provided for this template.
		</p>
	{/if}

	{#if template.locked && template.lockedReason}
		<Alert.Root>
			<Alert.Title>Locked prerequisite</Alert.Title>
			<Alert.Description>{template.lockedReason}</Alert.Description>
		</Alert.Root>
	{/if}
</li>

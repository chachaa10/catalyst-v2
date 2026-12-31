<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import FileTextIcon from "@hugeicons/core-free-icons/FileTextIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import { requirementStatusTone } from "./display.ts";
	import type { RequirementListItemView } from "./types.ts";

	interface Props {
		item: RequirementListItemView;
	}

	let { item }: Props = $props();
</script>

<a
	href={resolve(toAppPath(`/student/requirements/${item.slug}`))}
	class="flex min-h-11 flex-col gap-3 px-4 py-4 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-start sm:justify-between sm:px-5"
>
	<div class="min-w-0 flex-1">
		<p class="text-base font-medium break-words text-foreground">
			{item.name}
		</p>
		<div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
			<span>{item.isRequired ? "Required" : "Optional"}</span>
			{#if item.deadline}
				<span class="inline-flex items-center gap-1">
					<HugeiconsIcon
						icon={Calendar03Icon}
						class="size-3.5 shrink-0"
						aria-hidden="true"
					/>
					Due {formatStudentDate(item.deadline)}
				</span>
			{/if}
			{#if item.late}
				<StatusBadge label="Late" tone="danger" />
			{/if}
			{#if item.hasTemplate}
				<span class="inline-flex items-center gap-1">
					<HugeiconsIcon
						icon={FileTextIcon}
						class="size-3.5 shrink-0"
						aria-hidden="true"
					/>
					Template v{item.templateVersion ?? 1}
				</span>
			{/if}
		</div>
		{#if item.locked && item.lockedReason}
			<p class="mt-2 max-w-2xl text-sm break-words text-muted-foreground">
				{item.lockedReason}
			</p>
		{/if}
	</div>
	<div class="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
		<div class="flex flex-col items-start gap-1.5 sm:items-end">
			<StatusBadge
				label={item.statusLabel}
				tone={requirementStatusTone(item.statusKey)}
			/>
			{#if item.nextAction}
				<span class="text-sm font-medium text-primary">
					{item.nextAction.label}
				</span>
			{/if}
		</div>
		<HugeiconsIcon
			icon={ArrowRight01Icon}
			class="size-4 shrink-0 text-muted-foreground"
			aria-hidden="true"
		/>
	</div>
</a>

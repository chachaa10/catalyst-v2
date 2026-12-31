<script lang="ts">
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import {
		formatStudentDate,
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";

	import { ojtCompletionTone } from "./display.ts";
	import type {
		OjtCompletionSummary,
		OjtPlacementStatusKey,
	} from "./types.ts";

	interface Props {
		completion: OjtCompletionSummary;
		statusKey: OjtPlacementStatusKey;
	}

	let { completion, statusKey }: Props = $props();

	const Icon = $derived(
		completion.state === "completed" ? CheckmarkCircle02Icon : Clock01Icon
	);

	const targetState = $derived.by(() => {
		if (completion.state === "no_target") {
			return "Not set";
		}

		if (completion.targetReached) {
			return "Reached";
		}

		return "Not reached";
	});
</script>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="ojt-completion-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="flex min-w-0 items-start gap-3">
			<span
				class="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-primary/5 text-primary"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={Icon} class="size-5" />
			</span>
			<div class="min-w-0">
				<h2 id="ojt-completion-heading" class="text-lg font-semibold">
					Completion and eligibility
				</h2>
				<p class="mt-0.5 text-sm text-muted-foreground">
					Hours target, adviser decision and official completion dates.
				</p>
			</div>
		</div>
		<StatusBadge
			label={completion.label}
			tone={ojtCompletionTone(completion.state, statusKey)}
		/>
	</div>

	<p class="text-sm leading-6 break-words text-foreground">
		{completion.detail}
	</p>

	<dl class="grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Hours target
			</dt>
			<dd class="mt-1 text-sm font-medium">{targetState}</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official completion date
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{formatStudentDate(completion.officialCompletionDate)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Adviser decision recorded
			</dt>
			<dd class="mt-1 text-sm font-medium">
				{completion.completedAt === null
					? "Not recorded"
					: formatStudentDateTime(completion.completedAt)}
			</dd>
		</div>
	</dl>

	<p
		class="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-5 break-words text-muted-foreground"
	>
		{completion.note}
	</p>
</section>

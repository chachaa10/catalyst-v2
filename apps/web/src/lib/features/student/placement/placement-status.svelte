<script lang="ts">
	import { cn } from "#lib/utils.js";

	import { formatStudentDate } from "#lib/features/student/format.ts";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";

	import type {
		ClearanceState,
		PlacementDetailView,
	} from "./types.ts";

	interface Props {
		view: PlacementDetailView;
	}

	let { view }: Props = $props();

	const clearanceLabels: Record<ClearanceState, string> = {
		awaiting_review: "Awaiting review",
		cleared: "Cleared",
		none: "None",
		not_submitted: "Not submitted",
		returned: "Returned",
	};

	const clearanceTones: Record<
		ClearanceState,
		"success" | "warning" | "danger" | "active" | "neutral" | "attention"
	> = {
		awaiting_review: "attention",
		cleared: "success",
		none: "neutral",
		not_submitted: "warning",
		returned: "danger",
	};

	const clearanceTone = $derived(clearanceTones[view.clearance.state]);

	const attendanceTone = $derived.by(() => {
		if (view.attendance.unlocked) {
			return "success";
		}

		if (
			view.status === "completed" ||
			view.status === "cancelled" ||
			view.status === "terminated"
		) {
			return "neutral";
		}

		return "warning";
	});
</script>

<div class="flex flex-col gap-4">
	<div class="grid gap-4 lg:grid-cols-2">
		<section
			class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"
			aria-labelledby="placement-clearance-heading"
		>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 id="placement-clearance-heading" class="text-lg font-semibold">
					Clearance
				</h2>
				<div class="flex flex-wrap items-center gap-2">
					<StatusBadge
						label={clearanceLabels[view.clearance.state]}
						tone={clearanceTone}
					/>
					<StatusBadge
						label={view.clearance.granted ? "Clearance granted" : "Not granted"}
						tone={view.clearance.granted ? "success" : "neutral"}
					/>
				</div>
			</div>
			<p class="text-sm text-muted-foreground">
				Clearance covers your deployment documents and official dates. Permission
				to log attendance is checked separately.
			</p>
			{#if view.clearance.reviewFeedback}
				<p
					class="rounded-lg border border-state-warning-ink/30 bg-state-warning-soft px-3 py-2 text-sm text-state-warning-ink break-words"
				>
					{view.clearance.reviewFeedback}
				</p>
			{/if}
			<dl class="grid gap-2 text-sm sm:grid-cols-3">
				{#if view.clearance.submittedAt}
					<div>
						<dt class="text-xs text-muted-foreground">Submitted</dt>
						<dd class="font-medium">
							{formatStudentDate(view.clearance.submittedAt)}
						</dd>
					</div>
				{/if}
				{#if view.clearance.reviewedAt}
					<div>
						<dt class="text-xs text-muted-foreground">Reviewed</dt>
						<dd class="font-medium">
							{formatStudentDate(view.clearance.reviewedAt)}
						</dd>
					</div>
				{/if}
				{#if view.clearance.revision !== null}
					<div>
						<dt class="text-xs text-muted-foreground">Revision</dt>
						<dd class="font-mono font-medium">{view.clearance.revision}</dd>
					</div>
				{/if}
			</dl>
		</section>

		<section
			class={cn(
				"flex flex-col gap-3 rounded-xl border p-4 sm:p-5",
				view.attendance.unlocked
					? "border-state-success-ink/30 bg-state-success-soft"
					: "border-state-warning-ink/30 bg-state-warning-soft"
			)}
			aria-labelledby="placement-attendance-heading"
		>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2
					id="placement-attendance-heading"
					class="text-lg font-semibold text-foreground"
				>
					Attendance
				</h2>
				<StatusBadge label={view.attendance.label} tone={attendanceTone} />
			</div>
			<p class="text-sm text-foreground break-words">{view.attendance.reason}</p>
			<p class="text-sm text-foreground break-words">
				<span class="font-medium">Who acts next:</span>
				{view.attendance.actor}
			</p>
			{#if !view.attendance.unlocked && view.stageKey === "cleared_to_start" && view.officialStartDate}
				<p class="text-sm text-muted-foreground">
					Attendance opens on {formatStudentDate(view.officialStartDate)} in
					Philippine time.
				</p>
			{/if}
		</section>
	</div>

	{#if view.blockers.length > 0}
		<section
			class="rounded-xl border border-border bg-card p-4 sm:p-5"
			aria-labelledby="placement-blockers-heading"
		>
			<h2 id="placement-blockers-heading" class="text-lg font-semibold">
				What is blocking attendance
			</h2>
			<ul class="mt-3 divide-y divide-border">
				{#each view.blockers as blocker (blocker.key)}
					<li class="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
						<p class="text-sm font-medium break-words">{blocker.title}</p>
						<p class="text-sm text-muted-foreground break-words">
							{blocker.detail}
						</p>
						<p class="text-xs text-muted-foreground break-words">
							Who acts next: {blocker.actor}
						</p>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

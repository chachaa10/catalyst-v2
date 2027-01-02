<script lang="ts">
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import DayEditor from "#lib/features/student/work/time/day-editor.svelte";
	import WeekGrid from "#lib/features/student/work/time/week-grid.svelte";
	import type { TimeActionData } from "#lib/features/student/work/time/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const ready = $derived(loaded.time.kind === "ready" ? loaded.time : null);

	const actionForm: TimeActionData | undefined = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Time records · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Time records"
		description="Record attendance manually for each day. Use one session or up to six intervals. Your adviser reviews submitted records."
	/>

	{#if loaded.time.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your time records"
			description={loaded.time.message}
			href="/student/time-records"
			actionLabel="Try again"
		/>
	{:else if loaded.time.kind === "blocked"}
		<FeedbackState
			kind="empty"
			title="Time records need an active placement"
			description={loaded.time.blockedReason}
			href="/student/placement"
			actionLabel="Open My placement"
		/>
	{:else if ready !== null}
		<div
			class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]"
		>
			<WeekGrid workspace={ready} />
			<DayEditor form={actionForm} workspace={ready} />
		</div>
		<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
			<HugeiconsIcon icon={Clock01Icon} class="size-4" aria-hidden="true" />
			<span>
				Daily limit: {ready.dailyLimitMinutes} min. Approved records count toward official
				hours. Only your adviser approves, returns or corrects records.
			</span>
		</div>
	{/if}
</div>

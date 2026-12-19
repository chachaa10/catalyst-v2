<script lang="ts">
	import NotebookPenIcon from "@hugeicons/core-free-icons/NotebookPenIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import JournalEditor from "#lib/features/student/work/journal/journal-editor.svelte";
	import JournalSidebar from "#lib/features/student/work/journal/journal-sidebar.svelte";
	import { journalHref } from "#lib/features/student/work/journal/helpers.ts";
	import type { JournalActionData } from "#lib/features/student/work/journal/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const ready = $derived(data.journal.kind === "ready" ? data.journal : null);
	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as JournalActionData)
	);
</script>

<svelte:head>
	<title>Daily journal · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Daily journal"
		description="Private notes for each placement day. Journaling is optional, and only you can read your entries."
	>
		{#if ready !== null}
			<Button
				href={journalHref(ready.today, data.query)}
				variant="outline"
				class="min-h-11"
			>
				<HugeiconsIcon icon={NotebookPenIcon} data-icon="inline-start" aria-hidden="true" />
				Write today's entry
			</Button>
		{/if}
	</PageHeader>

	{#if data.journal.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your journal"
			description={data.journal.message}
			href="/student/journal"
			actionLabel="Try again"
		/>
	{:else if data.journal.kind === "blocked"}
		<FeedbackState
			kind="empty"
			title="Daily journal opens with an active placement"
			description={data.journal.blockedReason}
			href="/student/placement"
			actionLabel="Open My placement"
		/>
	{:else if ready !== null}
		<div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
			<JournalEditor
				form={actionForm}
				placementCompany={ready.placement.companyName}
				query={ready.search}
				saved={actionForm?.saved}
				selectedDate={ready.selectedDate}
				selectedEntry={ready.selected}
				today={ready.today}
			/>
			<JournalSidebar
				dateNotice={ready.dateNotice}
				entries={ready.entries}
				query={ready.search}
				selectedDate={ready.selectedDate}
				today={ready.today}
				totalCount={ready.totalCount}
			/>
		</div>
	{/if}
</div>

<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import MoaView from "#lib/features/student/work/moa/moa-view.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const backHref = $derived(
		`/student/records/${encodeURIComponent(data.placementSlug)}`
	);
</script>

<svelte:head>
	<title>MOA terms · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="MOA terms"
		description="Present the school MOA first. Propose a revision or company-authored terms for adviser review. A proposal never grants coverage by itself."
	>
		<Button href={backHref} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
			Back to placement record
		</Button>
		<Button href="/student/templates" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={FileCheckIcon} class="size-4" aria-hidden="true" />
			Forms and templates
		</Button>
	</PageHeader>

	{#if data.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your MOA terms"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if data.result.kind === "ready"}
		<MoaView
			view={data.result.value}
			placementSlug={data.placementSlug}
			form={form ?? undefined}
		/>
	{/if}
</div>

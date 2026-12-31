<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PostingDetail from "#lib/features/student/recruitment/discovery/posting-detail.svelte";
	import { buildCompanyHref } from "#lib/features/student/recruitment/discovery/view.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Internship details · Student · Catalyst</title>
</svelte:head>

{#if data.kind === "error"}
	<div class="flex max-w-4xl flex-col gap-5">
		<FeedbackState
			kind="error"
			title="We could not load this internship"
			description={data.message}
			href={data.returnHref}
			actionLabel="Back to results"
		/>
	</div>
{:else}
	<div class="flex max-w-4xl flex-col gap-4">
		<div class="rounded-xl border border-border bg-card shadow-sm">
			<PostingDetail
				backHref={data.returnHref}
				bookmarkAction="?/setBookmark"
				bookmarkMode="detail"
				companyHref={buildCompanyHref(data.posting.company.slug)}
				mode="full"
				posting={data.posting}
				returnTo={data.detailHref}
			/>
		</div>
	</div>
{/if}

<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";

	import type { ApplyPageData } from "#lib/server/student/recruitment/apply/load.server.ts";

	import ApplyWizard from "./apply-wizard.svelte";

	interface Props {
		data: ApplyPageData;
	}

	let { data }: Props = $props();
</script>

{#if data.kind === "error"}
	<FeedbackState
		kind="error"
		title="We could not load the application form"
		description={data.message}
		href={`/student/postings/${data.postingSlug}`}
		actionLabel="Back to internship"
	/>
{:else}
	<ApplyWizard {data} />
{/if}

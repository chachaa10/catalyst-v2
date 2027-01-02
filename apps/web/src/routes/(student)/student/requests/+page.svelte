<script lang="ts">
	import Flag01Icon from "@hugeicons/core-free-icons/Flag01Icon";
	import PlusIcon from "@hugeicons/core-free-icons/PlusIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import RequestsList from "#lib/features/student/account/requests/requests-list.svelte";
	import type { RequestFilters } from "#lib/features/student/account/requests/helpers.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const ready = $derived(loaded.page.kind === "ready" ? loaded.page.value : null);

	const filters = $derived<RequestFilters>(
		ready === null
			? { kind: "all", status: "all" }
			: { kind: ready.kindFilter, status: ready.statusFilter }
	);
</script>

<svelte:head>
	<title>Help and requests · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Help and requests"
		description="Track placement changes, account corrections and confidential concerns in one place."
	>
		<Button href="/student/requests/new" class="min-h-11">
			<HugeiconsIcon icon={PlusIcon} data-icon="inline-start" aria-hidden="true" />
			New request
		</Button>
		<Button href="/student/requests/new?type=concern" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={Flag01Icon} data-icon="inline-start" aria-hidden="true" />
			Report a concern
		</Button>
	</PageHeader>

	{#if loaded.page.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your requests"
			description={loaded.page.message}
			href="/student/requests"
			actionLabel="Try again"
		/>
	{:else if ready}
		<RequestsList page={ready} {filters} />
	{/if}
</div>

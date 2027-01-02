<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import ApplicationComparePage from "#lib/features/applications/company/application-compare-page.svelte";

	import type { PageProps } from "./$types";

	let { data }: PageProps = $props();

	const loaded = $derived(await data.deferred);
	const compareData = $derived({ ...loaded, account: data.account });

	const backHref = $derived(
		loaded.postingId.length > 0
			? `/company-representative/applications?postingId=${encodeURIComponent(loaded.postingId)}`
			: "/company-representative/applications"
	);
</script>

<svelte:head>
	<title>Compare candidates · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Compare candidates"
		description="Compare up to 3 applicants for one posting using shared facts only. No rankings are shown."
	>
		<Button href={backHref} variant="outline">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to applications
		</Button>
	</PageHeader>

	<ApplicationComparePage data={compareData} />
</div>

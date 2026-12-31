<script lang="ts">
	import OfferComparePage from "#lib/features/applications/student/offers/offer-compare-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Compare offers · Student · Catalyst</title>
</svelte:head>

<OfferComparePage {data} />

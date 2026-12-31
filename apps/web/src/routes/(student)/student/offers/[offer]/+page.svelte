<script lang="ts">
	import OfferDetailPage from "#lib/features/applications/student/offers/offer-detail-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Offer details · Student · Catalyst</title>
</svelte:head>

<OfferDetailPage {data} />

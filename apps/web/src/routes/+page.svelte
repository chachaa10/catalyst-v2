<script lang="ts">
	import LandingPage from "#lib/features/landing/landing-page.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<LandingPage year={data.year} />

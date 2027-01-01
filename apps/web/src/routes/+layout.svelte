<script lang="ts">
	import type { Snippet } from "svelte";

	import TermsAcceptanceDialog from "#lib/features/terms/terms-acceptance-dialog.svelte";
	import AppProviders from "#lib/shell/app-providers.svelte";

	import type { LayoutData } from "./$types";

	import "@/app.css";

	interface Props {
		children: Snippet;
		data: LayoutData;
	}

	let { children, data }: Props = $props();
</script>

<AppProviders />
{@render children()}
<TermsAcceptanceDialog terms={data.termsHold ?? null} />

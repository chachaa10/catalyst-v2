<script lang="ts">
	import { page } from "$app/state";

	import { Button } from "#lib/components/ui/button/index.js";

	const status = $derived(page.status);
	const title = $derived(status === 404 ? "Page not found" : "Something went wrong");

	const description = $derived(
		status === 404
			? "The page does not exist or you do not have access to it."
			: "The page could not be loaded. Try again or contact the school office."
	);
</script>

<svelte:head>
	<title>{title} · Catalyst</title>
</svelte:head>

<main
	class="grid min-h-svh place-items-center bg-background px-4 py-12 text-foreground"
>
	<div class="flex w-full max-w-md flex-col items-center gap-4 text-center">
		<img src="/catalyst-logo.png" alt="Catalyst" class="size-11 object-contain" />
		<p class="font-mono text-xs text-muted-foreground">{status}</p>
		<h1 class="text-2xl font-semibold tracking-tight">{title}</h1>
		<p class="text-sm text-muted-foreground">{description}</p>
		<Button href="/">Back to home</Button>
	</div>
</main>

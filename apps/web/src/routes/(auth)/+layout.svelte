<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { resolve } from "$app/paths";
	import { page } from "$app/state";
	import { Button } from "#lib/components/ui/button/index.js";
	import { mode, ModeWatcher, toggleMode } from "mode-watcher";
	import { onMount } from "svelte";
	import { prefersReducedMotion } from "svelte/motion";
	import { fade } from "svelte/transition";
	import type { Snippet } from "svelte";

	import AscentArt from "#lib/auth/ascent-art.svelte";
	import "@/lib/auth/auth-stage.css";

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();

	const isRegister = $derived(
		page.url.pathname.endsWith("/sign-up/company-representative")
	);

	let ready = $state(false);

	onMount(() => {
		requestAnimationFrame(() => {
			ready = true;
		});
	});

	const pageTransition = $derived({
		delay: ready && !prefersReducedMotion.current ? 220 : 0,
		duration: ready && !prefersReducedMotion.current ? 380 : 0,
	});
</script>

<ModeWatcher />

<div
	class={[
		"auth-stage",
		"font-sans",
		isRegister && "is-register",
		ready && "ready",
	]}
>
	<div class="auth-scenery" aria-hidden="true">
		<AscentArt />
	</div>

	<aside class="auth-veil" aria-hidden="true">
		<div class="auth-picture">
			<div class="auth-art">
				<AscentArt />
			</div>
		</div>
		<div class="auth-caption">
			<h2>Internship Portal</h2>
			<p>La Concepcion College</p>
		</div>
	</aside>

	<section class="auth-pane">
		<header class="auth-pane-header">
			<div class="auth-brand">
				<img src="/catalyst-logo.png" alt="" />
				<div>
					<span class="auth-brand-name">Catalyst</span>
					<span class="auth-brand-sub">La Concepcion College</span>
				</div>
			</div>
			<Button
				type="button"
				variant="outline"
				size="icon"
				onclick={toggleMode}
				aria-label={mode.current === "dark"
					? "Switch to light theme"
					: "Switch to dark theme"}
			>
				{#if mode.current === "dark"}
					<HugeiconsIcon icon={Sun01Icon} class="size-5" aria-hidden="true" />
				{:else}
					<HugeiconsIcon icon={Moon01Icon} class="size-5" aria-hidden="true" />
				{/if}
			</Button>
		</header>

		<main class="auth-pane-main">
			{#key page.url.pathname}
				<div class="auth-page" in:fade={pageTransition}>
					{@render children()}
				</div>
			{/key}
		</main>

		<footer class="auth-pane-footer">
			<div class="auth-footer-links">
				<a href={resolve(toAppPath("/privacy"))}>Privacy</a>
				<a href={resolve(toAppPath("/terms-and-conditions"))}>Terms</a>
			</div>
		</footer>
	</section>
</div>

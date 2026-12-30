<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import PrinterIcon from "@hugeicons/core-free-icons/PrinterIcon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { ModeWatcher, mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Toaster } from "#lib/components/ui/sonner/index.js";
	import { cn } from "#lib/utils.js";

	interface Props {
		children: Snippet;
		current: "privacy" | "terms";
	}

	let { children, current }: Props = $props();

	const navLinkClass = (active: boolean) =>
		cn(
			"inline-flex h-8 items-center rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
			active
				? "bg-card text-foreground shadow-sm ring-1 ring-border"
				: "text-muted-foreground hover:text-foreground"
		);
</script>

<ModeWatcher />
<Toaster position="bottom-right" richColors closeButton />

<div class="doc-shell flex min-h-svh flex-col bg-background text-foreground">
	<a
		href="#document-content"
		class="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
	>
		Skip to document
	</a>

	<header class="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md print:hidden">
		<div
			class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
		>
			<a
				href={resolve(toAppPath("/login"))}
				class="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
			>
				<img
					src="/catalyst-logo.png"
					alt=""
					class="size-9 shrink-0 object-contain dark:rounded-md dark:bg-brand-on-navy dark:p-1"
				/>
				<span class="flex min-w-0 flex-col">
					<span class="text-base leading-none font-bold tracking-tight sm:text-lg">
						Catalyst
					</span>
					<span
						class="mt-1 hidden text-[11px] leading-none font-medium text-muted-foreground sm:block"
					>
						La Concepcion College
					</span>
				</span>
			</a>

			<div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
				<nav
					aria-label="Legal documents"
					class="flex items-center gap-0.5 rounded-lg border border-border/80 bg-muted/60 p-1"
				>
					<a
						href={resolve(toAppPath("/terms-and-conditions"))}
						aria-current={current === "terms" ? "page" : undefined}
						class={navLinkClass(current === "terms")}
					>
						Terms
					</a>
					<a
						href={resolve(toAppPath("/privacy"))}
						aria-current={current === "privacy" ? "page" : undefined}
						class={navLinkClass(current === "privacy")}
					>
						Privacy
					</a>
				</nav>

				<Button
					type="button"
					variant="outline"
					class="h-10 gap-2 px-3 print:hidden"
					onclick={() => window.print()}
					aria-label="Print this page"
				>
					<HugeiconsIcon icon={PrinterIcon} class="size-4" aria-hidden="true" />
					<span class="hidden sm:inline">Print</span>
				</Button>

				<Button
					type="button"
					variant="outline"
					size="icon"
					class="size-10"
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
			</div>
		</div>
	</header>

	<main class="flex-1">
		{@render children()}
	</main>

	<footer class="border-t border-border bg-muted/25 print:hidden">
		<div
			class="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"
		>
			<p>Catalyst Internship Portal · La Concepcion College</p>
			<div class="flex items-center gap-5">
				<a
					href={resolve(toAppPath("/login"))}
					class="font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline"
				>
					Sign in
				</a>
				<a
					href={resolve(toAppPath("/terms-and-conditions"))}
					class="font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline"
				>
					Terms
				</a>
				<a
					href={resolve(toAppPath("/privacy"))}
					class="font-medium underline-offset-4 transition-colors hover:text-foreground hover:underline"
				>
					Privacy
				</a>
			</div>
		</div>
	</footer>
</div>

<style>
	@media print {
		:global(html) {
			color-scheme: light !important;
		}

		:global(body) {
			background: Canvas !important;
			color: CanvasText !important;
		}

		.doc-shell {
			min-height: 0 !important;
			background: Canvas !important;
			color: CanvasText !important;
		}
	}
</style>

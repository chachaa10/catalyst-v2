<script lang="ts">
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	interface Props {
		children: Snippet;
		lead: string;
		title: string;
	}

	let { children, lead, title }: Props = $props();

	const steps = [
		{ detail: "The employer and the MOA.", label: "Company" },
		{ detail: "The student starts on site.", label: "Placement" },
		{ detail: "Hours, reports, and evaluations.", label: "Record" },
		{ detail: "Both parties confirm the finish.", label: "Completion" },
	];
</script>

<div class="flex min-h-svh flex-col bg-background text-foreground">
	<div class="bg-primary px-5 py-5 text-primary-foreground sm:px-8 lg:hidden">
		<div class="flex items-center gap-3">
			<img src="/catalyst-logo.png" alt="" class="size-11 shrink-0 object-contain" />
			<div>
				<p class="text-sm font-semibold">Catalyst</p>
				<p class="text-xs text-primary-foreground/70">La Concepcion College</p>
			</div>
		</div>
		<p class="mt-4 max-w-md text-sm leading-6 text-primary-foreground/80">
			A record that follows every student from first application to final
			completion.
		</p>
	</div>

	<div class="grid flex-1 lg:grid-cols-[44%_56%]">
		<aside
			class="relative hidden overflow-hidden bg-primary text-primary-foreground lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:px-12 lg:py-10"
			aria-label="About Catalyst"
		>
			<div
				class="pointer-events-none absolute inset-0"
				aria-hidden="true"
			>
				<div
					class="absolute -left-40 top-24 size-[560px] rounded-full border-[90px] border-primary-foreground/10"
				></div>
				<div
					class="absolute -right-56 bottom-10 size-[420px] rounded-full border-[70px] border-primary-foreground/10"
				></div>
			</div>

			<div class="relative flex items-center gap-3">
				<img src="/catalyst-logo.png" alt="" class="size-12 shrink-0 object-contain" />
				<div>
					<p class="text-sm font-semibold tracking-[0.02em]">
						La Concepcion College
					</p>
					<p class="text-xs text-primary-foreground/70">
						Office of Industry Relations and Placement
					</p>
				</div>
			</div>

			<div class="relative mt-10 max-w-md flex-1">
				<h2 class="font-serif text-4xl font-semibold leading-tight tracking-tight">
					Internship records, from application to completion.
				</h2>
				<p class="mt-4 text-base leading-7 text-primary-foreground/75">
					One record for every student, employer, and adviser. Placements,
					hours, reports, and confirmations stay in one place.
				</p>

				<ol class="mt-10 flex flex-col gap-5" aria-label="Record path">
					{#each steps as step, index (step.label)}
						<li class="flex items-start gap-4">
							<span
								class="grid size-8 shrink-0 place-items-center rounded-full border border-primary-foreground/30 bg-primary-foreground/10 text-sm font-semibold"
								aria-hidden="true"
							>
								{index + 1}
							</span>
							<span>
								<span class="block text-sm font-semibold">{step.label}</span>
								<span class="mt-0.5 block text-sm leading-5 text-primary-foreground/65">
									{step.detail}
								</span>
							</span>
						</li>
					{/each}
				</ol>
			</div>

			<p class="relative mt-8 text-xs leading-5 text-primary-foreground/60">
				Student record registry and internship dispatch
			</p>
		</aside>

		<main class="flex flex-col px-5 py-6 sm:px-10 lg:px-14 lg:py-8">
			<div class="flex items-center justify-between gap-4">
				<div class="hidden items-center gap-2.5 lg:flex">
					<img src="/catalyst-logo.png" alt="" class="size-9 shrink-0 object-contain" />
					<p class="text-sm font-semibold tracking-[0.04em]">CATALYST</p>
				</div>
				<span class="lg:hidden"></span>
				<Button
					type="button"
					onclick={toggleMode}
					aria-label={mode.current === "dark"
						? "Switch to light theme"
						: "Switch to dark theme"}
					class="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-muted"
				>
					{#if mode.current === "dark"}
						<HugeiconsIcon icon={Sun01Icon} class="size-5" aria-hidden="true" />
					{:else}
						<HugeiconsIcon icon={Moon01Icon} class="size-5" aria-hidden="true" />
					{/if}
				</Button>
			</div>

			<div class="mx-auto flex w-full max-w-[430px] flex-1 flex-col justify-center py-10 lg:py-14">
				<h1 class="font-serif text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
					{title}
				</h1>
				<p class="mt-3 max-w-[400px] text-base leading-7 text-muted-foreground">
					{lead}
				</p>
				<div class="mt-8">
					{@render children()}
				</div>
			</div>
		</main>
	</div>
</div>

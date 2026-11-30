<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		lead,
		children
	}: {
		title: string;
		lead: string;
		children: Snippet;
	} = $props();

	const steps = [
		{ detail: 'The employer and the MOA.', label: 'Company' },
		{ detail: 'The student starts on site.', label: 'Placement' },
		{ detail: 'Hours, reports, and evaluations.', label: 'Record' },
		{ detail: 'Both parties confirm the finish.', label: 'Completion' }
	];
</script>

<div class="min-h-svh bg-background text-foreground">
	<div class="lg:grid lg:min-h-svh lg:grid-cols-[52%_48%]">
		<aside class="relative hidden overflow-hidden bg-primary px-12 py-10 text-primary-foreground lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col">
			<div class="pointer-events-none absolute inset-0 opacity-[0.08]" aria-hidden="true">
				<div class="absolute -left-40 top-24 size-[560px] rounded-full border-[90px] border-white"></div>
				<div class="absolute -right-56 bottom-10 size-[420px] rounded-full border-[70px] border-white"></div>
			</div>

			<div class="relative flex items-center gap-3">
				<div class="flex size-10 items-center justify-center rounded-full bg-white text-[10px] font-bold tracking-tight text-primary-hover">
					LCC
				</div>
				<div>
					<p class="text-sm font-semibold tracking-[0.02em]">La Concepcion College</p>
					<p class="mt-0.5 text-[11px] text-white/70">Office of Industry Relations &amp; Placement</p>
				</div>
			</div>

			<div class="relative mt-14 flex flex-1 items-center gap-10">
				<div class="w-[64%] max-w-[460px] shrink-0">
					<div class="aspect-[4/3] overflow-hidden rounded-t-[220px] rounded-b-xl border-[10px] border-white/95 bg-primary-hover shadow-[0_30px_70px_-30px_rgba(10,40,70,0.7)]">
						<img
							src="/lcc-campus.jpg"
							alt="The La Concepcion College campus facade"
							class="h-full w-full object-cover"
							width="455"
							height="356"
						/>
					</div>
					<p class="mt-4 text-xs text-white/65">La Concepcion College campus</p>
				</div>

				<ol class="hidden xl:block" aria-label="Record path">
					{#each steps as step, index (step.label)}
						<li class="relative pb-7 pl-12 last:pb-0">
							{#if index < steps.length - 1}
								<span class="absolute left-[13px] top-8 h-[calc(100%-1.5rem)] w-px bg-white/20" aria-hidden="true"></span>
							{/if}
							<span class="absolute left-0 top-0 flex size-7 items-center justify-center rounded-full border border-white/30 bg-white/10 text-[11px] font-semibold">
								{index + 1}
							</span>
							<p class="text-sm font-semibold">{step.label}</p>
							<p class="mt-1 max-w-[170px] text-xs leading-5 text-white/65">{step.detail}</p>
						</li>
					{/each}
				</ol>
			</div>

			<p class="relative mt-10 text-[11px] text-white/55">Student Record Registry &amp; Internship Dispatch</p>
		</aside>

		<div class="relative overflow-hidden bg-primary px-6 pb-8 pt-6 text-primary-foreground lg:hidden">
			<div class="pointer-events-none absolute -right-24 -top-32 size-80 rounded-full border-[60px] border-white/10" aria-hidden="true"></div>
			<div class="relative flex items-center gap-3">
				<div class="flex size-9 items-center justify-center rounded-full bg-white text-[9px] font-bold tracking-tight text-primary-hover">
					LCC
				</div>
				<div>
					<p class="text-sm font-semibold">La Concepcion College</p>
					<p class="mt-0.5 text-[11px] text-white/70">Office of Industry Relations &amp; Placement</p>
				</div>
			</div>
			<div class="relative mt-6 flex items-end gap-4">
				<div class="h-28 w-40 shrink-0 overflow-hidden rounded-t-[90px] rounded-b-lg border-4 border-white/95 bg-primary-hover">
					<img
						src="/lcc-campus.jpg"
						alt="The La Concepcion College campus facade"
						class="h-full w-full object-cover"
						width="455"
						height="356"
					/>
				</div>
				<p class="pb-1 text-sm leading-6 text-white/75">A record that follows every student from first application to final completion.</p>
			</div>
		</div>

		<main class="auth-panel flex min-h-svh flex-col bg-card px-6 py-8 sm:px-10 lg:min-h-svh lg:px-16 lg:py-12">
			<div class="mx-auto flex w-full max-w-[430px] flex-1 flex-col">
				<div class="hidden items-center gap-2.5 lg:flex">
					<div class="flex size-10 items-center justify-center rounded-full bg-primary text-[10px] font-bold tracking-tight text-primary-foreground">
						LCC
					</div>
					<div>
						<p class="text-sm font-semibold tracking-[0.04em] text-foreground">CATALYST</p>
						<p class="text-[11px] text-muted-foreground">La Concepcion College</p>
					</div>
				</div>

				<div class="mt-10 lg:mt-14">
					<h1 class="text-[2.5rem] font-bold leading-[1.08] tracking-[-0.02em] text-foreground">{title}</h1>
					<p class="mt-4 max-w-[400px] text-base leading-7 text-muted-foreground">{lead}</p>
					<div class="mt-9">
						{@render children()}
					</div>
				</div>

				<div class="mt-auto pt-10 text-xs leading-5 text-muted-foreground">
					<p>Need help? Contact the OJT office.</p>
				</div>
			</div>
		</main>
	</div>
</div>

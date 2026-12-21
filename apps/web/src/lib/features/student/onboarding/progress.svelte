<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import type { OnboardingStep } from "@catalyst-v2/core/students";

	interface Props {
		step: OnboardingStep;
	}

	let { step }: Props = $props();

	const steps = [
		{ id: "school", label: "School details" },
		{ id: "personal", label: "Personal information" },
		{ id: "preferences", label: "Internship preferences" },
		{ id: "review", label: "Review and finish" },
	] as const;

	const currentIndex = $derived(
		steps.findIndex((item) => item.id === step) + 1
	);
</script>

<nav aria-label="Onboarding steps" class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<p class="text-sm font-medium">
			Step {currentIndex} of {steps.length}
		</p>
		<p class="text-xs text-muted-foreground">
			Progress saves as you continue. You can resume this flow later.
		</p>
	</div>
	<ol class="grid gap-2 sm:grid-cols-4">
		{#each steps as item, index (item.id)}
			<li>
				<a
					href={resolve(toAppPath(`/student/onboarding?step=${item.id}`))}
					aria-current={step === item.id ? "step" : undefined}
					class="flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring {step ===
					item.id
						? 'border-state-info-ink bg-state-info-soft font-semibold text-foreground'
						: 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'}"
				>
					<span
						class="grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold {step ===
						item.id
							? 'border-state-info-ink bg-state-info-soft text-state-info-ink'
							: 'border-border'}"
						aria-hidden="true"
					>
						{index + 1}
					</span>
					<span class="min-w-0 leading-4">{item.label}</span>
				</a>
			</li>
		{/each}
	</ol>
</nav>

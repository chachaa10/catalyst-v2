<script lang="ts">
	import { resolve } from "$app/paths";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { OnboardingStep } from "@catalyst-v2/core/students";

	import { toAppPath } from "#lib/navigation/app-path.js";

	interface Props {
		step: OnboardingStep;
	}

	let { step }: Props = $props();

	const steps = [
		{ id: "school", label: "School details", short: "School" },
		{ id: "personal", label: "Personal information", short: "Personal" },
		{ id: "preferences", label: "Internship preferences", short: "Preferences" },
		{ id: "review", label: "Review and finish", short: "Review" },
	] as const;

	const currentIndex = $derived(
		steps.findIndex((item) => item.id === step)
	);

	const currentStep = $derived(steps[currentIndex] ?? steps[0]);
	const currentNumber = $derived(currentIndex + 1);
</script>

<nav aria-label="Onboarding steps" class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
		<p class="text-sm font-medium">Step {currentNumber} of {steps.length}</p>
		<p class="text-xs text-muted-foreground">{currentStep.label}</p>
	</div>
	<div
		class="h-1.5 w-full overflow-hidden rounded-full bg-muted"
		role="progressbar"
		aria-label="Onboarding progress"
		aria-valuemin={1}
		aria-valuemax={steps.length}
		aria-valuenow={currentNumber}
	>
		<div
			class="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-200"
			style:width={`${(currentNumber / steps.length) * 100}%`}
		></div>
	</div>
	<ol class="flex flex-wrap items-center gap-1.5">
		{#each steps as item, index (item.id)}
			<li class="min-w-0">
				<a
					href={resolve(toAppPath(`/student/onboarding?step=${item.id}`))}
					aria-current={step === item.id ? "step" : undefined}
					aria-label={`Step ${index + 1}: ${item.label}`}
					class="flex min-h-11 items-center gap-2 rounded-full border px-1.5 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-3 {step ===
					item.id
						? 'border-state-info-ink bg-state-info-soft font-semibold text-foreground'
						: 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'}"
				>
					<span
						class="grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold {step ===
						item.id
							? 'border-state-info-ink bg-state-info-ink text-background'
							: 'border-border'}"
						aria-hidden="true"
					>
						{#if index < currentIndex}
							<HugeiconsIcon icon={Tick02Icon} class="size-3.5" />
						{:else}
							{index + 1}
						{/if}
					</span>
					<span class="hidden sm:inline">{item.short}</span>
				</a>
			</li>
		{/each}
	</ol>
</nav>
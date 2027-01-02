<script lang="ts">
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PersonalStep from "#lib/features/student/onboarding/personal-step.svelte";
	import PreferencesStep from "#lib/features/student/onboarding/preferences-step.svelte";
	import Progress from "#lib/features/student/onboarding/progress.svelte";
	import ReviewStep from "#lib/features/student/onboarding/review-step.svelte";
	import SchoolStep from "#lib/features/student/onboarding/school-step.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const profile = $derived(
		loaded.onboarding.kind === "ready" ? loaded.onboarding.value : null
	);

	const actionForm = $derived(form ?? undefined);

	const firstName = $derived(
		profile === null ? "" : (profile.givenName.trim().split(/\s+/u)[0] ?? "")
	);

	const heading = $derived(
		firstName === "" ? "Welcome to Catalyst" : `Welcome, ${firstName}`
	);
</script>

<svelte:head>
	<title>Welcome · Student · Catalyst</title>
</svelte:head>

<div class="min-h-svh bg-background text-foreground">
	<main class="mx-auto flex w-full max-w-[820px] flex-col gap-4 px-4 pt-5 pb-6 sm:px-6 sm:pt-7">
		<header class="flex flex-col">
			<div class="flex items-center gap-2">
				<span
					class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"
					aria-hidden="true"
				>
					<HugeiconsIcon icon={GraduationCapIcon} class="size-5" />
				</span>
				<span class="text-sm font-semibold tracking-tight">Catalyst</span>
				<span class="ml-auto text-xs text-muted-foreground">Student onboarding</span>
			</div>
			<h1 class="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">{heading}</h1>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Set up your OJT profile in four short steps.
			</p>
		</header>

		{#if loaded.onboarding.kind === "error"}
			<FeedbackState
				kind="error"
				title="We could not load your onboarding"
				description={loaded.onboarding.message}
				href="/student/onboarding"
				actionLabel="Try again"
			/>
		{:else if profile !== null}
			<Progress step={data.step} />

			{#if data.step === "school"}
				<SchoolStep {profile} />
			{:else if data.step === "personal"}
				<PersonalStep {profile} form={actionForm} />
			{:else if data.step === "preferences"}
				<PreferencesStep {profile} form={actionForm} />
			{:else}
				<ReviewStep {profile} form={actionForm} />
			{/if}
		{/if}
	</main>
</div>
<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import type { ProfileActionData } from "#lib/features/student/account/profile/types.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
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

	const profile = $derived(
		data.onboarding.kind === "ready" ? data.onboarding.value : null
	);

	const actionForm = $derived(form ?? undefined);
</script>

<svelte:head>
	<title>Welcome · Student · Catalyst</title>
</svelte:head>

<div class="min-h-svh bg-background text-foreground">
	<div class="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-8">
		<div class="flex items-center gap-3">
			<img src="/catalyst-logo.png" alt="" class="size-10 shrink-0 object-contain" />
			<div class="min-w-0">
				<p class="text-sm leading-5 font-bold">Catalyst</p>
				<p class="text-xs leading-4 text-muted-foreground">Student welcome</p>
			</div>
		</div>

		<PageHeader
			title="Welcome to Catalyst"
			description="Review your school details, confirm your contact information and set internship preferences. Each step saves as you continue."
		/>

		{#if data.onboarding.kind === "error"}
			<FeedbackState
				kind="error"
				title="We could not load your onboarding"
				description={data.onboarding.message}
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
	</div>
</div>

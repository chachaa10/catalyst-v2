<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import ProfileSettings from "#lib/features/users/account/profile-settings.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import Overview from "#lib/features/student/account/profile/overview.svelte";
	import Personal from "#lib/features/student/account/profile/personal.svelte";
	import Skills from "#lib/features/student/account/profile/skills.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const profile = $derived(
		loaded.profile.kind === "ready" ? loaded.profile.value : null
	);

	const actionForm = $derived(form ?? undefined);

	const navItems = [
		{ id: "overview", label: "Overview" },
		{ id: "personal", label: "Personal information" },
		{ id: "skills", label: "Skills & preferences" },
	] as const;
</script>

<svelte:head>
	<title>My profile · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="My profile"
		description="Review your student record, edit personal information and skills, and request corrections for protected fields."
	/>

	{#if loaded.profile.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your profile"
			description={loaded.profile.message}
			href="/student/profile"
			actionLabel="Try again"
		/>
	{:else if profile !== null}
		<nav aria-label="Profile sections" class="border-b border-border">
			<ul class="flex flex-wrap gap-1">
				{#each navItems as item (item.id)}
					<li>
						<a
							href={resolve(toAppPath(`/student/profile?section=${item.id}`))}
							aria-current={data.section === item.id ? "page" : undefined}
							class="inline-flex min-h-11 items-center rounded-t-md border-b-2 px-3 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring {data.section ===
							item.id
								? 'border-state-info-ink bg-state-info-soft font-semibold text-foreground'
								: 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'}"
						>
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		{#if data.section === "personal"}
			<Personal {profile} form={actionForm} />
		{:else if data.section === "skills"}
			<Skills {profile} form={actionForm} />
		{:else}
			<div class="mb-6">
				<ProfileSettings
					account={data.account}
					form={actionForm}
					profileHref="/student/profile"
					securityHref="/student/security"
				/>
			</div>
			<Overview {profile} />
		{/if}
	{/if}
</div>

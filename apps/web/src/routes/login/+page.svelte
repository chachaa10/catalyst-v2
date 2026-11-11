<script lang="ts">
	import AuthShell from '../../components/auth-shell.svelte';
	import SignInForm from '../../components/sign-in-form.svelte';
	import SignUpForm from '../../components/sign-up-form.svelte';

	let showSignIn = $state(true);

	const copy = $derived(
		showSignIn
			? {
					lead: 'Use your school email, or your student number and initial password.',
					title: 'Sign in to your record.'
				}
			: {
					lead: 'For employers only. The OJT office reviews every company before it can post.',
					title: 'Create a company account.'
				}
	);
</script>

<svelte:head>
	<title>{showSignIn ? 'Sign in' : 'Employer sign up'} · Catalyst</title>
	<meta
		name="description"
		content="Sign in to the Catalyst Internship Portal at La Concepcion College. Employers can create a company account."
	/>
</svelte:head>

<AuthShell title={copy.title} lead={copy.lead}>
	{#if showSignIn}
		<SignInForm switchToSignUp={() => (showSignIn = false)} />
	{:else}
		<SignUpForm switchToSignIn={() => (showSignIn = true)} />
	{/if}
</AuthShell>

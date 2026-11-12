<script lang="ts">
	import RoleDashboard from '../../../components/role-dashboard.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	interface DashboardCard {
		description: string;
		label: string;
		value: string;
	}

	interface QuickAction {
		description: string;
		label: string;
		planned?: boolean;
	}

	const cards: DashboardCard[] = [
		{
			description: 'Verification cases assigned to you.',
			label: 'Assigned cases',
			value: '0'
		},
		{
			description: 'Cases that need an accreditation decision.',
			label: 'Awaiting decision',
			value: '0'
		},
		{
			description: 'Companies with an open verification case.',
			label: 'Companies in review',
			value: '0'
		},
		{
			description: 'Reviews you closed in the active term.',
			label: 'Completed reviews',
			value: '—'
		}
	];

	const quickActions: QuickAction[] = [
		{
			description: 'Open the queue of cases assigned to you.',
			label: 'Review a case',
			planned: true
		},
		{
			description: 'Record the decision for an assigned case after the MOA check.',
			label: 'Decide accreditation',
			planned: true
		},
		{
			description: 'Read the profile of a company in an assigned case.',
			label: 'Read a company profile',
			planned: true
		},
		{
			description: 'Read the postings of a company in an assigned case.',
			label: 'Read a posting',
			planned: true
		},
		{
			description: 'Read accreditation and compliance reports.',
			label: 'Read reports',
			planned: true
		}
	];

	const planned: string[] = [
		'Assigned case queue with filter and search.',
		'Accreditation decision form with the MOA check.',
		'Company profile read view for assigned cases.',
		'Accreditation and compliance reports.'
	];
</script>

<svelte:head>
	<title>Auditor dashboard · Catalyst</title>
	<meta
		name="description"
		content="Auditor dashboard with assigned cases, decisions, and company reviews."
	/>
</svelte:head>

<RoleDashboard
	title="Auditor dashboard · Catalyst"
	eyebrow="Auditor workspace"
	description="This workspace holds the verification cases assigned to you. Read each case and record one accreditation decision. You cannot edit company data and you cannot see student grades."
	scopeLabel={data.actor.scopeType}
	scopeValue={data.actor.scopeId ?? 'Not assigned'}
	{cards}
	{quickActions}
	{planned}
/>

<script lang="ts">
	import RoleShell from '../../../components/role-shell.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	interface NavItem {
		href?: string;
		label: string;
	}

	interface NavGroup {
		items: NavItem[];
		label: string;
	}

	const navGroups: NavGroup[] = [
		{ items: [{ href: '/auditor', label: 'Dashboard' }], label: 'Overview' },
		{ items: [{ label: 'Assigned cases' }], label: 'Cases' },
		{ items: [{ label: 'Companies' }], label: 'Companies' },
		{ items: [{ label: 'Reports' }], label: 'Reports' }
	];
</script>

<RoleShell roleLabel="Auditor" user={data.user} {navGroups}>
	{@render children()}
</RoleShell>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	let drawerOpen = $state(false);

	interface NavItem {
		href?: string;
		label: string;
	}

	interface NavGroup {
		items: NavItem[];
		label: string;
	}

	const groups: NavGroup[] = [
		{ items: [{ href: '/admin', label: 'Dashboard' }], label: 'Overview' },
		{
			items: [{ href: '/admin/students', label: 'Students' }, { href: '/admin/advisers', label: 'Advisers' }, { href: '/admin/auditors', label: 'Auditors' }],
			label: 'People'
		},
		{
			items: [
				{ href: '/admin/terms', label: 'Terms' },
				{ href: '/admin/sections', label: 'Sections' },
				{ href: '/admin/section-courses', label: 'Section courses' },
				{ href: '/admin/catalog', label: 'Catalog' }
			],
			label: 'Academics'
		},
		{ items: [{ href: '/admin/placements', label: 'Placements' }], label: 'Placements' },
		{
			items: [
				{ href: '/admin/companies', label: 'Companies' },
				{ href: '/admin/memberships', label: 'Memberships' },
				{ href: '/admin/moas', label: 'MOAs' },
				{ href: '/admin/verification', label: 'Verification cases' }
			],
			label: 'Companies'
		},
		{ items: [{ href: '/admin/approvals', label: 'Approvals' }], label: 'Decisions' },
		{ items: [{ href: '/admin/reports', label: 'Reports' }], label: 'Reports' },
		{
			items: [
				{ href: '/admin/permissions', label: 'Permissions' },
				{ href: '/admin/audit', label: 'Audit' },
				{ href: '/admin/archive', label: 'Archive' },
				{ href: '/admin/data-requests', label: 'Data requests' }
			],
			label: 'Governance'
		},
		{
			items: [
				{ href: '/admin/settings/profile', label: 'Profile' },
				{ href: '/admin/settings/security', label: 'Security' }
			],
			label: 'Settings'
		}
	];

	interface Crumb {
		href: string;
		label: string;
	}

	const crumbs = $derived.by(() => {
		const segments = page.url.pathname.split('/').filter(Boolean);
		if (segments[0] !== 'admin') {
			return [];
		}
		const trail: Crumb[] = [{ href: '/admin', label: 'Admin' }];
		const last = segments.at(-1) ?? 'admin';
		if (last === 'admin') {
			trail.push({ href: '/admin', label: 'Dashboard' });
			return trail;
		}
		if (segments[1] === 'settings') {
			trail.push({ href: '#', label: 'Settings' });
		} else {
			const group = groups.find((entry) =>
				entry.items.some((item) => item.href === page.url.pathname)
			);
			if (group) {
				trail.push({ href: '#', label: group.label });
			}
		}
		const label = last.replaceAll('-', ' ').replaceAll(/\b\w/gu, (c) => c.toUpperCase());
		trail.push({ href: page.url.pathname, label });
		return trail;
	});

	const isActive = (href?: string) => href !== undefined && page.url.pathname === href;

	const closeDrawer = () => {
		drawerOpen = false;
	};

	const signOut = async () => {
		await authClient.signOut({
			fetchOptions: {
				onSuccess: () => goto('/login')
			}
		});
	};

	const displayName = $derived(data.user.name || data.user.email.split('@')[0] || 'Admin');
</script>

<svelte:head>
	<title>Admin · Catalyst</title>
</svelte:head>

<div class="min-h-svh bg-lcc-chalk text-lcc-ink">
	<div class="mx-auto flex min-h-svh max-w-[1440px]">
		<aside
			class="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-lcc-line bg-lcc-paper md:flex"
			aria-label="Admin navigation"
		>
			<div class="flex items-center gap-2.5 border-b border-lcc-line px-5 py-4">
				<div
					class="flex size-9 items-center justify-center rounded-full bg-lcc-cobalt text-[9px] font-bold text-white"
				>
					LCC
				</div>
				<div>
					<p class="text-sm font-bold tracking-[0.04em]">CATALYST</p>
					<p class="text-[11px] text-lcc-stone">Admin workspace</p>
				</div>
			</div>
			<nav class="flex-1 overflow-y-auto px-3 py-4">
				{#each groups as group}
					<p
						class="px-3 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone first:pt-0"
					>
						{group.label}
					</p>
					<ul class="space-y-0.5">
						{#each group.items as item}
							<li>
								{#if item.href}
									<a
										href={item.href}
										aria-current={isActive(item.href) ? 'page' : undefined}
										class="block rounded-lg px-3 py-2 text-sm transition {isActive(item.href)
											? 'bg-lcc-cobalt-soft font-semibold text-lcc-cobalt-deep'
											: 'text-lcc-ink hover:bg-lcc-chalk'}"
									>
										{item.label}
									</a>
								{:else}
									<span
										class="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-lcc-stone/70"
										aria-disabled="true"
										title="Planned for a later lane"
									>
										{item.label}
										<span class="text-[10px] font-medium uppercase tracking-[0.06em]">Planned</span>
									</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/each}
			</nav>
		</aside>

		{#if drawerOpen}
			<div
				class="fixed inset-0 z-40 md:hidden"
				role="dialog"
				aria-modal="true"
				aria-label="Admin navigation"
			>
				<button
					class="absolute inset-0 bg-lcc-ink/40"
					aria-label="Close navigation"
					onclick={closeDrawer}
				></button>
				<aside
					class="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-lcc-paper shadow-[0_24px_60px_-32px_rgba(27,36,40,0.35)]"
				>
					<div class="flex items-center justify-between border-b border-lcc-line px-5 py-4">
						<div class="flex items-center gap-2.5">
							<div
								class="flex size-9 items-center justify-center rounded-full bg-lcc-cobalt text-[9px] font-bold text-white"
							>
								LCC
							</div>
							<p class="text-sm font-bold tracking-[0.04em]">CATALYST</p>
						</div>
						<button
							type="button"
							onclick={closeDrawer}
							class="flex size-11 items-center justify-center rounded-lg text-lcc-stone hover:bg-lcc-chalk"
							aria-label="Close navigation"
						>
							<svg
								class="size-5"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								aria-hidden="true"
							>
								<path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
							</svg>
						</button>
					</div>
					<nav class="flex-1 overflow-y-auto px-3 py-4">
						{#each groups as group}
							<p
								class="px-3 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone first:pt-0"
							>
								{group.label}
							</p>
							<ul class="space-y-0.5">
								{#each group.items as item}
									<li>
										{#if item.href}
											<a
												href={item.href}
												onclick={closeDrawer}
												aria-current={isActive(item.href) ? 'page' : undefined}
												class="block rounded-lg px-3 py-2.5 text-sm transition {isActive(item.href)
													? 'bg-lcc-cobalt-soft font-semibold text-lcc-cobalt-deep'
													: 'text-lcc-ink hover:bg-lcc-chalk'}"
											>
												{item.label}
											</a>
										{:else}
											<span
												class="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-lcc-stone/70"
												aria-disabled="true"
											>
												{item.label}
												<span class="text-[10px] font-medium uppercase tracking-[0.06em]">Planned</span>
											</span>
										{/if}
									</li>
								{/each}
							</ul>
						{/each}
					</nav>
				</aside>
			</div>
		{/if}

		<div class="flex min-w-0 flex-1 flex-col">
			<header class="sticky top-0 z-30 border-b border-lcc-line bg-lcc-paper">
				<div class="flex h-16 items-center gap-3 px-4 sm:px-6">
					<button
						type="button"
						onclick={() => (drawerOpen = true)}
						class="flex size-11 items-center justify-center rounded-lg text-lcc-ink hover:bg-lcc-chalk md:hidden"
						aria-label="Open navigation"
					>
						<svg
							class="size-5"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
						>
							<path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round" />
						</svg>
					</button>
					<nav aria-label="Breadcrumb" class="min-w-0 flex-1">
						<ol class="flex min-w-0 items-center gap-1.5 text-sm">
							{#each crumbs as crumb, index}
								{#if index > 0}
									<li aria-hidden="true" class="shrink-0 text-lcc-stone">/</li>
								{/if}
								<li class="truncate">
									{#if index === crumbs.length - 1}
										<span aria-current="page" class="font-semibold text-lcc-ink">{crumb.label}</span>
									{:else if crumb.href === '#'}
										<span class="text-lcc-stone">{crumb.label}</span>
									{:else}
										<a
											href={crumb.href}
											class="text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 hover:decoration-lcc-cobalt"
										>
											{crumb.label}
										</a>
									{/if}
								</li>
							{/each}
						</ol>
					</nav>
					<div class="flex shrink-0 items-center gap-3">
						<div class="hidden text-right sm:block">
							<p class="max-w-[180px] truncate text-sm font-semibold">{displayName}</p>
							<p class="text-[11px] capitalize text-lcc-stone">{data.actor.role}</p>
						</div>
						<div
							class="flex size-9 items-center justify-center rounded-full bg-lcc-cobalt-soft text-xs font-bold text-lcc-cobalt-deep"
							aria-hidden="true"
						>
							{displayName.slice(0, 1).toUpperCase()}
						</div>
						<button
							type="button"
							onclick={signOut}
							class="inline-flex h-11 items-center rounded-lg border border-lcc-line bg-lcc-paper px-4 text-sm font-semibold text-lcc-ink transition hover:bg-lcc-chalk focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt"
						>
							Sign out
						</button>
					</div>
				</div>
			</header>

			<main class="flex-1 px-4 py-6 sm:px-6 lg:px-8">
				<div class="mx-auto w-full max-w-[1180px]">
					{@render children()}
				</div>
			</main>
		</div>
	</div>
</div>

<script lang="ts">
 import {resolve} from '$app/paths';
 import {Button} from '#lib/components/ui/button/index.js';
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import UsersIcon from "@hugeicons/core-free-icons/UsersIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { toneForStatus } from "#lib/components/shared/status-tone.ts";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import HomeEmpty from "#lib/features/role-home/components/home-empty.svelte";
	import HomeError from "#lib/features/role-home/components/home-error.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import {
		formatHomeDate,
		statusLabel,
	} from "#lib/features/role-home/role-home.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	const loaded = $derived(await data.deferred);
</script>

<svelte:head>
	<title>Company Representative home · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<div class="flex flex-wrap gap-2">
		<Button href={resolve('company-representative/authority')}>
			Company claims and changes
		</Button>
		<Button href={resolve('company-representative/registration')}>
			Company registration
		</Button>
		<Button
			href={resolve('company-representative/evidence')}
			variant="outline"
		>
			Evidence renewals
		</Button>
		<Button
			href={resolve('company-representative/postings')}
			variant="outline"
		>
			Internship postings
		</Button>
		<Button
			href={resolve('company-representative/applications')}
			variant="outline"
		>
			Applicant review
		</Button>
	</div>
	{#if loaded.summary.kind === "error"}
		<HomeError message={loaded.summary.message} />
	{:else if loaded.summary.kind === "empty"}
		<HomeEmpty
			icon={UsersIcon}
			title="No company memberships yet"
			text="You are not listed as a member of any company. Talk to a company representative or the school office to request membership."
		/>
	{:else}
		{@const memberships = loaded.summary.value}
		<Card>
			<CardHeader>
				<h2 class="flex items-center gap-2 text-lg leading-6 font-semibold">
					<span
						class="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
						aria-hidden="true"
					>
						<HugeiconsIcon
							icon={UsersIcon}
							class="size-4"
							aria-hidden="true"
						/>
					</span>
					Company memberships
				</h2>
			</CardHeader>
			<CardContent>
				<ul class="flex flex-col divide-y divide-border">
					{#each memberships as membership, index (index)}
						<li class="py-4 first:pt-0 last:pb-0">
							<div
								class="flex flex-wrap items-center justify-between gap-2"
							>
								<p class="text-base leading-6 font-semibold">
									{membership.companyName}
								</p>
								<StatusBadge
									label={statusLabel(membership.status)}
									tone={toneForStatus(membership.status)}
								/>
							</div>
							<p class="mt-1 text-sm text-muted-foreground">
								Requested {formatHomeDate(membership.requestedAt)}
							</p>
							{#if membership.reason !== null && membership.reason.length > 0}
								<p class="mt-1 text-sm text-muted-foreground">
									{membership.reason}
								</p>
							{/if}
						</li>
					{/each}
				</ul>

			</CardContent>
		</Card>
	{/if}
</RoleHomeShell>

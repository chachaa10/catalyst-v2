<script lang="ts">
import StaffBroadcasts from "#lib/features/staff-broadcasts.svelte"
import EmailOptions from "#lib/features/broadcast-email.svelte"
 import { resolve } from '$app/paths';
 import { Button } from '#lib/components/ui/button/index.js';
	import ClipboardListIcon from "@hugeicons/core-free-icons/ClipboardListIcon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import HomeEmpty from "#lib/features/role-home/components/home-empty.svelte";
	import HomeError from "#lib/features/role-home/components/home-error.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import {
		formatHomeDate,
		statusLabel,
	} from "#lib/features/role-home/role-home.ts";

	import type { ActionData,PageData } from "./$types";

	interface Props {
		data: PageData;form:ActionData;
	}

	let { data,form }: Props = $props();
	const loaded = $derived(await data.deferred);

	const kindLabel = (kind: string) => {
		switch (kind) {
			case "company_registration": {
				return "Company registration";
			}

			case "representative_authority": {
				return "Representative authority";
			}

			default: {
				return statusLabel(kind);
			}
		}
	};
</script>

<svelte:head>
	<title>Company Auditor home · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
<StaffBroadcasts posts={loaded.notices}/><EmailOptions/>{#if form?.message}<p role="status">{form.message}</p>{:else if form?.problem}<p role="alert">{form.problem}</p>{/if}
	<div class="flex flex-wrap gap-2">
		<Button href={resolve('auditor/queue')}>Verification queue</Button>
		<Button href={resolve('auditor/evidence')}>
			Evidence renewals
		</Button>
		<Button href={resolve('auditor/postings')} variant="outline">
			Posting takedowns
		</Button>
		<Button href="/auditor/reports" variant="outline">Company reports</Button>
		<Button href={resolve('auditor/companies')} variant="outline">
			Company directory
		</Button>
	</div>
 {#if loaded.summary.kind === "error"}
		<HomeError message={loaded.summary.message} />
	{:else if loaded.summary.kind === "empty"}
		<HomeEmpty
			icon={ClipboardListIcon}
			title="No open reviews"
			text="No review requests are open for you at the moment. New requests assigned to you will appear here. Contact the school office if you expected a request."
		/>
	{:else}
		{@const reviews = loaded.summary.value}
		<Card>
			<CardHeader>
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 class="flex items-center gap-2 text-lg leading-6 font-semibold">
						<span
							class="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
							aria-hidden="true"
						>
							<HugeiconsIcon
								icon={ClipboardListIcon}
								class="size-4"
								aria-hidden="true"
							/>
						</span>
						Open reviews
					</h2>
					<span class="text-sm text-muted-foreground tabular-nums">
						{reviews.length}
						{reviews.length === 1 ? "request" : "requests"}
					</span>
				</div>
			</CardHeader>
			<CardContent>
				<ul class="flex flex-col divide-y divide-border">
					{#each reviews as review, index (index)}
						<li class="py-4 first:pt-0 last:pb-0">
							<div
								class="flex flex-wrap items-center justify-between gap-2"
							>
								<p class="text-base leading-6 font-semibold">
									{review.companyName}
								</p>
								<StatusBadge
									label={review.latestStatus === null
										? "Awaiting submission"
										: statusLabel(review.latestStatus)}
								/>
							</div>
							<p class="mt-1 text-sm text-muted-foreground">
								{kindLabel(review.kind)} ·
								{formatHomeDate(review.submittedAt ?? review.createdAt)}
							</p>
							{#if review.conflicted}
								<p class="mt-1 text-sm text-muted-foreground">
									Conflict declared
								</p>
							{/if}
						</li>
					{/each}
				</ul>

			</CardContent>
		</Card>
	{/if}
</RoleHomeShell>

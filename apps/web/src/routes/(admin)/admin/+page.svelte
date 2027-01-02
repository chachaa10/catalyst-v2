<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import CircleDashedIcon from "@hugeicons/core-free-icons/CircleDashedIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import ListChecksIcon from "@hugeicons/core-free-icons/ListChecksIcon";
	import MailXIcon from "@hugeicons/core-free-icons/MailXIcon";
	import RefreshCwIcon from "@hugeicons/core-free-icons/RefreshCwIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import { settle } from "#lib/settle.ts";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import {
		adminDashboardModel,
		failedNoticeCell,
		failedNoticeColumns,
		queueVisual,
	} from "#lib/features/admin/home-presentation.ts";
	import type { FailedNoticeRow } from "#lib/features/admin/home-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(
		adminDashboardModel({ setupFacts: loaded.setupFacts, term: loaded.term })
	);

	const primaryQueueKeys = new Set([
		"programs",
		"corrections",
		"pending-companies",
		"failed-notices",
	]);

	const queueGroups = $derived.by(() => {
		if (!loaded.home.ok) {
			return { clear: [], tiles: [] };
		}

		const {cards} = loaded.home.value;

		const tiles = cards.filter(
			(card) => primaryQueueKeys.has(card.key) || card.value > 0
		);

		const tileKeys = new Set(tiles.map((card) => card.key));

		return {
			clear: cards.filter((card) => !tileKeys.has(card.key)),
			tiles,
		};
	});

	const queuesNeedAction = $derived(
		loaded.home.ok
			? loaded.home.value.cards.filter((card) => card.value > 0).length
			: 0
	);

	let jobsPending = $state(false);
	let resendingNoticeIds = $state<string[]>([]);
</script>

<svelte:head>
	<title>Admin workspace · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4 text-sm">
	<PageHeader
		title="Overview"
		description="Review setup and manage outstanding work."
	>
		<Button href="/admin/announcements" variant="outline">Announcements</Button>
		<form
			novalidate
			method="POST"
			action="?/runJobs"
			use:enhance={() => {
				jobsPending = true;

				return async ({ update }) => {
					const outcome = await settle(() => update());
					jobsPending = false;

					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
		>
			<Button type="submit" variant="outline" disabled={jobsPending} aria-busy={jobsPending}>
				<HugeiconsIcon icon={RefreshCwIcon} data-icon="inline-start" aria-hidden="true" />
				{jobsPending ? "Running daily jobs" : "Run daily jobs"}
			</Button>
		</form>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-[14px] border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	{#snippet banner()}
		<section
			class="relative flex min-h-[188px] flex-col justify-center overflow-hidden rounded-[14px] border border-border p-4 shadow-sm"
			style="background-color: var(--admin-banner, var(--primary)); color: var(--admin-on-banner, var(--primary-foreground));"
			aria-labelledby="next-action-title"
		>
			<svg
				class="pointer-events-none absolute inset-y-0 right-0 h-full w-[29%]"
				viewBox="0 0 200 220"
				preserveAspectRatio="none"
				aria-hidden="true"
				focusable="false"
			>
				<path
					d="M22 238 C 72 148, 138 72, 214 26"
					fill="none"
					style="stroke: var(--admin-sky, var(--chart-1));"
					stroke-width="11"
					stroke-linecap="round"
					opacity="0.9"
				/>
				<path
					d="M58 250 C 104 172, 162 112, 214 66"
					fill="none"
					style="stroke: var(--admin-sky, var(--chart-1));"
					stroke-width="6"
					stroke-linecap="round"
					opacity="0.55"
				/>
				<path
					d="M94 262 C 136 196, 180 152, 214 110"
					fill="none"
					style="stroke: var(--admin-sky, var(--chart-1));"
					stroke-width="3.5"
					stroke-linecap="round"
					opacity="0.3"
				/>
			</svg>
			<svg
				class="pointer-events-none absolute top-[10%] right-[7%] h-9 w-9 sm:h-10 sm:w-10"
				viewBox="0 0 48 48"
				preserveAspectRatio="xMidYMid meet"
				aria-hidden="true"
				focusable="false"
			>
				<path
					d="M24 4 C25.2 15, 30 20.8, 44 24 C30 27.2, 25.2 33, 24 44 C22.8 33, 18 27.2, 4 24 C18 20.8, 22.8 15, 24 4 Z"
					style="fill: var(--admin-star);"
				/>
			</svg>
			<div class="relative z-10 max-w-[68%]">
				<h2
					id="next-action-title"
					class="text-2xl leading-7 font-bold tracking-tight"
				>
					{view.action.title}
				</h2>
				<p class="mt-1.5 max-w-xl text-sm leading-5 opacity-85">{view.action.description}</p>
				<div class="mt-4">
					{#if view.action.action}
						<Button
							href={view.action.action?.href}
							size="lg"
							class="bg-[var(--admin-banner-button-bg,var(--admin-on-banner))] text-[var(--admin-banner-button-ink,var(--admin-banner))] motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-[var(--admin-banner-button-hover-bg,var(--admin-on-banner))] focus-visible:ring-2 focus-visible:ring-[var(--admin-banner-button-focus-ring,var(--admin-sky))] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--admin-banner)] focus-visible:outline-none"
						>
							{view.action.action?.label}
						</Button>
					{:else if view.action.retry}
						<form novalidate method="GET">
							<Button
								type="submit"
								size="lg"
								class="bg-[var(--admin-banner-button-bg,var(--admin-on-banner))] text-[var(--admin-banner-button-ink,var(--admin-banner))] motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-[var(--admin-banner-button-hover-bg,var(--admin-on-banner))] focus-visible:ring-2 focus-visible:ring-[var(--admin-banner-button-focus-ring,var(--admin-sky))] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--admin-banner)] focus-visible:outline-none"
							>
								Retry
							</Button>
						</form>
					{/if}
				</div>
			</div>
		</section>
	{/snippet}

	{#if loaded.home.ok}
		{@const home = loaded.home.value}

		{#if home.work}
			{@const work = home.work}
			<section
				id="work-items"
				class="scroll-mt-6 rounded-[14px] border border-border bg-card p-4 shadow-sm"
				aria-labelledby="work-title"
			>
				<h2 id="work-title" class="text-lg leading-6 font-semibold">{work.title}</h2>
				{#if work.items.length}
					<ul class="mt-2 flex flex-col divide-y divide-border">
						{#each work.items as item (item)}
							<li class="break-words py-2.5 text-sm">{item}</li>
						{/each}
					</ul>
					<Button class="mt-3" href={resolve(toAppPath(work.href))} variant="outline">
						{work.action}
					</Button>
				{:else}
					<p class="mt-2 text-sm text-muted-foreground">No outstanding items in this queue.</p>
				{/if}
			</section>
		{/if}

		<div class="grid grid-cols-1 gap-3.5 xl:grid-cols-12">
			<div class="flex min-w-0 flex-col gap-3.5 xl:col-span-8">
				{@render banner()}

				<section
					id="failed-notices"
					aria-labelledby="notices-title"
					class="flex scroll-mt-6 min-w-0 flex-col rounded-[14px] border border-border bg-card p-4 shadow-sm xl:min-h-[300px] xl:flex-1"
				>
					<h2
						id="notices-title"
						class="flex flex-wrap items-center gap-2 text-lg leading-6 font-semibold"
					>
						<span
							class={`grid size-8 shrink-0 place-items-center rounded-[10px] ${home.counts.failedNotices > 0
								? "bg-state-danger-soft text-state-danger-ink"
								: "bg-muted text-muted-foreground"}`}
							aria-hidden="true"
						>
							<HugeiconsIcon icon={MailXIcon} class="size-[18px]" aria-hidden="true" />
						</span>
						Failed notices
						<span class="ml-auto text-[13px] font-normal text-muted-foreground tabular-nums">
							{home.unreadNotices} unread ·
							<span class={home.counts.failedNotices > 0 ? "font-medium text-state-danger-ink" : undefined}>
								{home.counts.failedNotices} failed
							</span>
						</span>
					</h2>
					{#if home.failedNotices.length === 0}
						<div class="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
							<span
								class="grid size-12 shrink-0 place-items-center rounded-full bg-state-success-soft text-state-success-ink"
								aria-hidden="true"
							>
								<HugeiconsIcon icon={CheckmarkCircle02Icon} class="size-6" aria-hidden="true" />
							</span>
							<p class="text-sm text-muted-foreground">No failed notices</p>
						</div>
					{:else}
						{#snippet noticeCell(notice: FailedNoticeRow, columnId: string)}
							{@const cell = failedNoticeCell(notice, columnId)}
							{#if cell.kind === "primary"}
								<span class="font-medium">{cell.text}</span>
							{:else if cell.kind === "numeric"}
								<span class="tabular-nums">{cell.text}</span>
							{:else if cell.kind === "truncated"}
								<span class="block max-w-64 truncate">{cell.text}</span>
							{:else if cell.kind === "text"}
								{cell.text}
							{:else if cell.kind === "action"}
								{@const resending = resendingNoticeIds.includes(notice.id)}
								<form
									novalidate
									method="POST"
									action="?/resend"
									use:enhance={() => {
										resendingNoticeIds = [...resendingNoticeIds, notice.id];

										return async ({ update }) => {
											const outcome = await settle(() => update());
											resendingNoticeIds = resendingNoticeIds.filter((id) => id !== notice.id);

											if (!outcome.ok) {
												throw outcome.error;
											}
										};
									}}
								>
									<input type="hidden" name="id" value={notice.id} />
									<Button type="submit" variant="outline" size="sm" disabled={resending} aria-busy={resending}>
										{resending ? "Resending…" : "Resend"}
									</Button>
								</form>
							{/if}
						{/snippet}

						<div class="mt-3 min-w-0">
							<DataTable
								rows={home.failedNotices}
								columns={failedNoticeColumns}
								rowKey={(notice: FailedNoticeRow) => notice.id}
								cell={noticeCell}
								label="Failed notices"
							/>
						</div>
					{/if}
				</section>

				{#if home.cohort}
					{@const cohort = home.cohort}
					<section
						aria-labelledby="cohort-title"
						class="rounded-[14px] border border-border bg-card p-4 shadow-sm"
					>
						<div class="flex items-center gap-2.5">
							<span
								class="grid size-8 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-primary"
								aria-hidden="true"
							>
								<HugeiconsIcon icon={UserGroupIcon} class="size-[18px]" aria-hidden="true" />
							</span>
							<h2 id="cohort-title" class="text-lg leading-6 font-semibold">Active term OJT cohort</h2>
						</div>
						<dl class="mt-2.5 grid grid-cols-2 gap-y-3 sm:grid-cols-4">
							{#each [["Enrolled", cohort.enrolled], ["With Placement", cohort.withPlacement], ["Deployed", cohort.deployed], ["Completed", cohort.completed]] as [label, count] (label)}
								<div class="min-w-0 sm:border-l sm:border-border sm:pl-3.5 sm:first:border-l-0 sm:first:pl-0">
									<dt class="text-[13px] leading-4 text-muted-foreground">{label}</dt>
									<dd class="mt-0.5 text-2xl leading-7 font-semibold tracking-tight tabular-nums">{count}</dd>
								</div>
							{/each}
						</dl>
					</section>
				{/if}
			</div>

			<div class="flex min-w-0 flex-col gap-3.5 xl:col-span-4">
				<section
					aria-labelledby="setup-title"
					class="flex min-w-0 flex-col rounded-[14px] border border-border bg-card p-4 shadow-sm"
				>
					<div class="flex items-center justify-between gap-3">
						<h2 id="setup-title" class="flex items-center gap-2.5 text-lg leading-6 font-semibold">
							<span
								class="grid size-8 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-primary"
								aria-hidden="true"
							>
								<HugeiconsIcon icon={ListChecksIcon} class="size-[18px]" aria-hidden="true" />
							</span>
							Setup checks
						</h2>
						{#if view.checks.length > 0}
							<p class="text-[13px] text-muted-foreground tabular-nums">
								{view.doneCount} of {view.checks.length} done
							</p>
						{/if}
					</div>
					{#if view.checks.length === 0}
						<p class="mt-3 text-muted-foreground">The setup status did not load.</p>
					{:else}
						<div
							class="mt-3 flex gap-1"
							role="progressbar"
							aria-label="Setup checks complete"
							aria-valuemin="0"
							aria-valuemax={view.checks.length}
							aria-valuenow={view.doneCount}
							aria-valuetext={`${view.doneCount} of ${view.checks.length} done`}
						>
							{#each view.checks as check (check.label)}
								<span
									aria-hidden="true"
									class={`h-1 flex-1 rounded-full motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none ${check.state === "done" ? "bg-primary" : "bg-border"}`}
								></span>
							{/each}
						</div>
						<ul class="mt-2 flex flex-1 flex-col divide-y divide-border">
							{#each view.checks as check (check.label)}
								<li class="flex min-w-0 flex-1">
									<a
										href={resolve(toAppPath(check.href))}
										class="-mx-2 grid min-h-[44px] min-w-0 flex-1 grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-1.5 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted"
									>
										{#if check.state === "done"}
											<HugeiconsIcon icon={CheckmarkCircle02Icon} class="size-[18px] shrink-0 text-state-success-ink" aria-hidden="true" />
										{:else if check.state === "blocked"}
											<HugeiconsIcon icon={TriangleAlertIcon} class="size-[18px] shrink-0 text-state-danger-ink" aria-hidden="true" />
										{:else}
											<HugeiconsIcon icon={CircleDashedIcon} class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
										{/if}
										<span class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
											<span class="min-w-0 font-medium">{check.label}</span>
											<span class="min-w-0 text-[13px] text-muted-foreground">{check.value}</span>
										</span>
										<StatusBadge
											label={check.state === "done" ? "Done" : check.state === "blocked" ? "Blocked" : "Open"}
											tone={check.state === "done" ? "success" : check.state === "blocked" ? "danger" : "attention"}
										/>
									</a>
								</li>
							{/each}
						</ul>
					{/if}
				</section>

				<section class="flex min-h-0 flex-1 flex-col" aria-labelledby="queues-title">
					<div class="flex items-center gap-2.5">
						<span
							class="grid size-8 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-primary"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={Layers01Icon} class="size-[18px]" aria-hidden="true" />
						</span>
						<h2 id="queues-title" class="text-lg leading-6 font-semibold">Work queues</h2>
						<p class="ml-auto text-[13px] text-muted-foreground tabular-nums">
							{queuesNeedAction} need action
						</p>
					</div>
					<ul class="mt-3 grid flex-1 auto-rows-fr grid-cols-2 gap-3">
						{#each queueGroups.tiles as card, index (card.key)}
							{@const queue = queueVisual(card.key, card.value)}
							{@const isClear = card.value === 0}
							{@const lastOdd = queueGroups.tiles.length % 2 === 1 && index === queueGroups.tiles.length - 1}
							<li class={lastOdd ? "col-span-2 min-w-0" : "min-w-0"}>
								<a
									data-sveltekit-reload
									href={resolve(toAppPath(card.href))}
									aria-label={`${card.label}: ${card.value}`}
									class="group flex h-full min-h-[112px] min-w-0 flex-col justify-between gap-3 rounded-[14px] border border-border bg-card p-4 shadow-sm motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted"
								>
									<span class="flex items-center justify-between gap-2">
										<span
											class={`grid size-8 shrink-0 place-items-center rounded-[10px] ${isClear ? "bg-muted text-muted-foreground" : queue.className}`}
											aria-hidden="true"
										>
											<HugeiconsIcon icon={queue.icon} class="size-[18px]" aria-hidden="true" />
										</span>
										<span
											class={`text-2xl leading-7 font-semibold tabular-nums ${isClear ? "text-muted-foreground" : "text-foreground"}`}
										>
											{card.value}
										</span>
									</span>
									<span
										class={`line-clamp-2 block min-h-[33px] text-[13px] leading-[1.28] font-medium ${isClear ? "text-muted-foreground" : "text-foreground"}`}
									>
										{card.label}
									</span>
								</a>
							</li>
						{/each}
					</ul>

					{#if queueGroups.clear.length > 0}
						<div class="mt-3 rounded-[14px] border border-border bg-card p-4 shadow-sm">
							<div class="flex items-center gap-2.5">
								<span
									class="grid size-7 shrink-0 place-items-center rounded-lg bg-state-success-soft text-state-success-ink"
									aria-hidden="true"
								>
									<HugeiconsIcon icon={CheckmarkCircle02Icon} class="size-4" aria-hidden="true" />
								</span>
								<h3 class="text-sm leading-5 font-semibold">All clear</h3>
								<p class="ml-auto text-xs text-muted-foreground tabular-nums">
									{queueGroups.clear.length} at zero
								</p>
							</div>
							<ul class="mt-1.5 flex flex-col divide-y divide-border">
								{#each queueGroups.clear as card (card.key)}
									{@const queue = queueVisual(card.key, card.value)}
									<li>
										<a
											data-sveltekit-reload
											href={resolve(toAppPath(card.href))}
											aria-label={`${card.label}: ${card.value}`}
											class="-mx-2 flex min-h-[34px] items-center gap-2 rounded-md px-2 py-1 text-[13px] text-muted-foreground motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted"
										>
											<HugeiconsIcon icon={queue.icon} class="size-4 shrink-0" aria-hidden="true" />
											<span class="min-w-0 truncate">{card.label}</span>
											<span class="ml-auto font-mono text-xs font-semibold tabular-nums">{card.value}</span>
										</a>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
				</section>
			</div>
		</div>
	{:else}
		{@render banner()}
		<FeedbackState
			kind="error"
			title="The home queues did not load"
			description={loaded.home.message}
			href="/admin"
			actionLabel="Retry"
		/>
	{/if}
</div>
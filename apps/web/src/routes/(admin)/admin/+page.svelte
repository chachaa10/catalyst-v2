<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import CircleDashedIcon from "@hugeicons/core-free-icons/CircleDashedIcon";
	import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import KeyRoundIcon from "@hugeicons/core-free-icons/KeyRoundIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import ListChecksIcon from "@hugeicons/core-free-icons/ListChecksIcon";
	import MailXIcon from "@hugeicons/core-free-icons/MailXIcon";
	import RefreshCwIcon from "@hugeicons/core-free-icons/RefreshCwIcon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { settle } from "#lib/settle.ts";

	import { nextAdminAction, adminSetupChecks } from "#lib/admin/home.ts";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const action = $derived(
		nextAdminAction({
			facts: data.setupFacts.ok ? { ok: true, value: data.setupFacts.value } : { ok: false },
			term: data.term,
		}),
	);

	const checks = $derived(
		adminSetupChecks({
			facts: data.setupFacts.ok ? { ok: true, value: data.setupFacts.value } : { ok: false },
			term: data.term,
		}),
	);

	const doneCount = $derived(checks.filter((check) => check.state === "done").length);

	interface QueueVisual {
		icon: IconSvgElement;
		className: string;
	}

	interface QueueVisuals {
		[key: string]: QueueVisual;
	}

	const StatusIcon = $derived.by(() => {
		switch (action.tone) {
			case "success": {
				return CheckmarkCircle02Icon;
			}

			case "danger": {
				return TriangleAlertIcon;
			}

			case "attention":
			case "warning": {
				return AlertCircleIcon;
			}

			default: {
				return Compass01Icon;
			}
		}
	});

	const queueVisuals: QueueVisuals = {
		"data-requests": { icon: InboxIcon, className: "bg-state-info-soft text-state-info-ink" },
		"open-overrides": { icon: KeyRoundIcon, className: "bg-role-adviser-soft text-role-adviser-ink" },
		"pending-companies": { icon: Building02Icon, className: "bg-role-employer-soft text-role-employer-ink" },
		"placements-near-end": { icon: Briefcase01Icon, className: "bg-state-warning-soft text-state-warning-ink" },
		"verification-cases": { icon: ShieldCheckIcon, className: "bg-state-success-soft text-state-success-ink" },
	};

	const queueIcon = (key: string, value: number) => {
		if (key === "failed-notices") {
			return {
				icon: MailXIcon,
				className: value > 0 ? "bg-state-danger-soft text-state-danger-ink" : "bg-muted text-muted-foreground",
			};
		}

		return queueVisuals[key] ?? { icon: InboxIcon, className: "bg-muted text-muted-foreground" };
	};

	let jobsPending = $state(false);
	let resendingNoticeIds = $state<string[]>([]);

	type FailedNoticeRow = Extract<PageData["home"], { ok: true }>["value"]["failedNotices"][number];

	const noticeColumns = [
		{ id: "subject", label: "Subject", value: (notice: FailedNoticeRow) => notice.subject },
		{ id: "recipient", label: "Recipient", value: (notice: FailedNoticeRow) => notice.recipientEmail },
		{ id: "attempts", label: "Attempts", value: (notice: FailedNoticeRow) => notice.attempts },
		{
			id: "error",
			label: "Error",
			value: (notice: FailedNoticeRow) => notice.error ?? "No error recorded",
		},
		{
			id: "created",
			label: "Created",
			value: (notice: FailedNoticeRow) => formatDateTime(notice.createdAt),
		},
		{
			id: "action",
			label: "Action",
			fixed: true,
			sortable: false,
			value: (notice: FailedNoticeRow) => notice.subject,
		},
	] as const;
</script>

<svelte:head>
	<title>Admin workspace · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6 text-sm">
	<PageHeader
		title="Overview"
		description="Review setup and manage outstanding work."
	>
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
					class="relative flex h-full flex-col justify-center overflow-hidden rounded-[14px] border border-border px-5 py-5 sm:px-6"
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
						<p class="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase opacity-80">
							<HugeiconsIcon icon={StatusIcon} class="size-3.5 shrink-0" aria-hidden="true" />
							{action.label}
						</p>
						<h2
							id="next-action-title"
							class="mt-2 text-2xl leading-8 font-bold tracking-tight"
							style="font-size: 24px; line-height: 30px;"
						>
							{action.title}
						</h2>
						<p class="mt-2 max-w-xl text-sm opacity-80">{action.description}</p>
						<div class="mt-4">
							{#if action.action}
								<Button
									href={action.action?.href}
									size="lg"
									class="bg-[var(--admin-banner-button-bg,var(--admin-on-banner))] text-[var(--admin-banner-button-ink,var(--admin-banner))] motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-[var(--admin-banner-button-hover-bg,var(--admin-on-banner))] focus-visible:ring-2 focus-visible:ring-[var(--admin-banner-button-focus-ring,var(--admin-sky))] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--admin-banner)] focus-visible:outline-none"
								>
									{action.action?.label}
								</Button>
							{:else if action.retry}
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

	{#if data.home.ok}
		<div class="grid gap-4 lg:grid-cols-[6fr_5fr]">
			{@render banner()}

			<aside
				class="flex min-w-0 flex-col rounded-[14px] border border-border bg-card px-5 py-5"
				aria-labelledby="setup-title"
			>
				<div class="flex items-center justify-between gap-3">
					<h2 id="setup-title" class="flex items-center gap-2 text-lg leading-6 font-semibold"><span class="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden="true"><HugeiconsIcon icon={ListChecksIcon} class="size-4" aria-hidden="true" /></span>Setup checks</h2>
					{#if checks.length > 0}
						<p class="text-[13px] text-muted-foreground tabular-nums">
							{doneCount} of {checks.length} done
						</p>
					{/if}
				</div>
				{#if checks.length === 0}
					<p class="mt-3 text-muted-foreground">The setup status did not load.</p>
				{:else}
					<div
						class="mt-3 flex gap-1"
						role="progressbar"
						aria-label="Setup checks complete"
						aria-valuemin="0"
						aria-valuemax={checks.length}
						aria-valuenow={doneCount}
						aria-valuetext={`${doneCount} of ${checks.length} done`}
					>
						{#each checks as check (check.label)}
							<span
								aria-hidden="true"
								class={`h-1 flex-1 rounded-full motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none ${check.state === "done" ? "bg-primary" : "bg-border"}`}
							></span>
						{/each}
					</div>
					<ul class="mt-1 flex flex-1 flex-col divide-y divide-border">
						{#each checks as check (check.label)}
							<li class="flex min-w-0 flex-1">
								<a
									href={resolve(toAppPath(check.href))}
									class="grid min-h-[44px] min-w-0 flex-1 grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-1.5 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted"
								>
									{#if check.state === "done"}
										<HugeiconsIcon icon={CheckmarkCircle02Icon} class="size-[18px] shrink-0 text-state-success-ink" aria-hidden="true" />
									{:else if check.state === "blocked"}
										<HugeiconsIcon icon={TriangleAlertIcon} class="size-[18px] shrink-0 text-state-danger-ink" aria-hidden="true" />
									{:else}
										<HugeiconsIcon icon={CircleDashedIcon} class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
									{/if}
									<span class="flex min-w-0 flex-col items-start sm:flex-row sm:items-baseline sm:gap-2 lg:flex-col lg:items-start lg:gap-0 xl:flex-row xl:items-baseline xl:gap-2">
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
			</aside>
		</div>

		<section aria-labelledby="queues-title">
			<h2 id="queues-title" class="flex items-center gap-2 text-lg leading-6 font-semibold">
				<span class="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
					<HugeiconsIcon icon={Layers01Icon} class="size-4" aria-hidden="true" />
				</span>
				Work queues
			</h2>
			<ul
				class="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-[14px] border border-border bg-border min-[768px]:grid-cols-3 min-[1280px]:grid-cols-6"
			>
				{#each data.home.value.cards as card (card.key)}
					{@const queue = queueIcon(card.key, card.value)}
					<li class="bg-card">
						<a
							href={resolve(toAppPath(card.href))}
							aria-label={`${card.label}: ${card.value}`}
							class="group relative flex h-full flex-col items-center justify-center px-3 py-3 text-center motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted"
						>
							<span class="flex items-center gap-2">
								<span
									class={`grid size-[28px] shrink-0 place-items-center rounded-lg ${queue.className}`}
									aria-hidden="true"
								>
									<HugeiconsIcon icon={queue.icon} class="size-4" />
								</span>
								<span class="text-2xl leading-7 font-semibold tabular-nums">{card.value}</span>
							</span>
							<span class="mt-1 block text-[13px] leading-[18px] text-muted-foreground">
								{card.label}
							</span>
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="absolute top-2 right-2 size-3.5 shrink-0 text-muted-foreground opacity-0 motion-safe:transition-opacity motion-safe:duration-150 motion-safe:ease-out motion-reduce:transition-none group-hover:opacity-100 group-focus-visible:opacity-100 rtl:-scale-x-100"
								aria-hidden="true"
							/>
						</a>
					</li>
				{/each}
			</ul>
		</section>

		<section id="failed-notices" aria-labelledby="notices-title" class="scroll-mt-24">
			<h2 id="notices-title" class="flex flex-wrap items-center gap-2 text-lg leading-6 font-semibold">
				<HugeiconsIcon
					icon={MailXIcon}
					class={`size-[18px] shrink-0 ${data.home.value.counts.failedNotices > 0 ? "text-state-danger-ink" : "text-muted-foreground"}`}
					aria-hidden="true"
				/>
				Failed notices
				<span class="text-sm font-normal text-muted-foreground tabular-nums">
					{data.home.value.unreadNotices} unread · {data.home.value.counts.failedNotices} failed
				</span>
			</h2>
			{#if data.home.value.failedNotices.length === 0}
				<p class="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
					<HugeiconsIcon icon={CheckmarkCircle02Icon} class="size-4 shrink-0 text-state-success-ink" aria-hidden="true" />
					No failed notices
				</p>
			{:else}
				{#snippet noticeCell(notice: FailedNoticeRow, columnId: string)}
					{#if columnId === "subject"}
						<span class="font-medium">{notice.subject}</span>
					{:else if columnId === "recipient"}
						{notice.recipientEmail}
					{:else if columnId === "attempts"}
						<span class="tabular-nums">{notice.attempts}</span>
					{:else if columnId === "error"}
						<span class="block max-w-64 truncate">{notice.error ?? "No error recorded"}</span>
					{:else if columnId === "created"}
						{formatDateTime(notice.createdAt)}
					{:else if columnId === "action"}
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

				<div class="mt-3">
					<FlexibleTable
						rows={data.home.value.failedNotices}
						columns={noticeColumns}
						rowKey={(notice: FailedNoticeRow) => notice.id}
						cell={noticeCell}
						label="Failed notices"
					/>
				</div>
			{/if}
		</section>
	{:else}
		{@render banner()}
		<FeedbackState
			kind="error"
			title="The home queues did not load"
			description={data.home.message}
			href="/admin"
			actionLabel="Retry"
		/>
	{/if}
</div>

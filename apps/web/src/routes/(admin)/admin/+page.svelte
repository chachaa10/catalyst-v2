<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import { nextAdminAction, adminSetupChecks } from "#lib/admin/home.ts";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus } from "#lib/admin/format.ts";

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

	const toneClass = (tone: string) => {
		if (tone === "danger") {
			return "border-state-danger-ink/40 bg-state-danger-soft";
		}

		if (tone === "success") {
			return "border-state-success-ink/40 bg-state-success-soft";
		}

		return "border-state-warning-ink/40 bg-state-warning-soft";
	};
</script>

<svelte:head>
	<title>Admin workspace · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Home"
		description={data.term ? `${data.term.name} is ${formatStatus(data.term.state)}.` : "No term is open yet."}
	>
		<form method="POST" action="?/runJobs" use:enhance>
			<Button
				type="submit"
				class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
			>
				Run daily jobs
			</Button>
		</form>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<section class="rounded-xl border px-4 py-4 {toneClass(action.tone)}" aria-labelledby="next-action-title">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<p class="text-xs font-semibold tracking-wide uppercase opacity-80">{action.label}</p>
				<h2 id="next-action-title" class="mt-1 text-lg font-semibold">{action.title}</h2>
				<p class="mt-1 max-w-2xl text-sm">{action.description}</p>
			</div>
			{#if action.action}
				<Button>
					{#snippet render({ props })}
						<a {...props} href={action.action?.href} class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
							{action.action?.label}
						</a>
					{/snippet}
				</Button>
			{:else if action.retry}
				<form method="GET">
					<Button
						type="submit"
						class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
					>
						Retry
					</Button>
				</form>
			{/if}
		</div>
	</section>

	{#if data.home.ok}
		<section aria-labelledby="queues-title">
			<h2 id="queues-title" class="text-base font-semibold">Queues</h2>
			<ul class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{#each data.home.value.cards as card (card.key)}
					<li>
						<a
							href={card.href}
							class="flex min-h-24 flex-col justify-between rounded-xl border border-border bg-card px-4 py-3 no-underline hover:bg-muted/60"
						>
							<span class="text-sm text-muted-foreground">{card.label}</span>
							<span class="text-2xl font-semibold">{card.value}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>

		<section aria-labelledby="setup-title">
			<h2 id="setup-title" class="text-base font-semibold">Setup checks</h2>
			{#if checks.length === 0}
				<p class="mt-2 text-sm text-muted-foreground">The setup status did not load.</p>
			{:else}
				<ul class="mt-3 flex flex-col gap-2">
					{#each checks as check (check.label)}
						<li class="rounded-lg border border-border bg-card px-4 py-3">
							<a href={check.href} class="flex flex-wrap items-center gap-3">
								<span class="min-w-40 flex-1 font-medium">{check.label}</span>
								<span class="text-sm text-muted-foreground">{check.value}</span>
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

		<section id="failed-notices" aria-labelledby="notices-title" class="scroll-mt-24">
			<h2 id="notices-title" class="text-base font-semibold">
				Failed notices
				<span class="ms-1 text-sm font-normal text-muted-foreground">
					{data.home.value.unreadNotices} unread · {data.home.value.counts.failedNotices} failed
				</span>
			</h2>
			{#if data.home.value.failedNotices.length === 0}
				<div class="mt-3">
					<FeedbackState kind="empty" title="No failed notices" description="Queued email notices that fail will appear here." />
				</div>
			{:else}
				<div class="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Subject</TableHead>
								<TableHead>Recipient</TableHead>
								<TableHead>Attempts</TableHead>
								<TableHead>Error</TableHead>
								<TableHead>Created</TableHead>
								<TableHead><span class="sr-only">Action</span></TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.home.value.failedNotices as notice (notice.id)}
								<TableRow>
									<TableCell class="font-medium">{notice.subject}</TableCell>
									<TableCell>{notice.recipientEmail}</TableCell>
									<TableCell>{notice.attempts}</TableCell>
									<TableCell class="max-w-64 truncate">{notice.error ?? "No error recorded"}</TableCell>
									<TableCell>{formatDateTime(notice.createdAt)}</TableCell>
									<TableCell>
										<form method="POST" action="?/resend" use:enhance>
											<input type="hidden" name="id" value={notice.id} />
											<Button type="submit">Resend</Button>
										</form>
									</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>
			{/if}
		</section>
	{:else}
		<FeedbackState
			kind="error"
			title="The home queues did not load"
			description={data.home.message}
			href="/admin"
			actionLabel="Retry"
		/>
	{/if}
</div>

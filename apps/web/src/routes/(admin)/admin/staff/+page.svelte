<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatDate, formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
</script>

<svelte:head>
	<title>Staff accounts · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Staff accounts"
		description={data.staff.ok
			? `${formatCount(data.staff.value.total, "staff account")} can be managed here.`
			: "Staff accounts."}
	>
		<Button>
			{#snippet render({ props })}
				<a
					{...props}
					href="/admin/staff/invite"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				>
					Invite staff
				</a>
			{/snippet}
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<FilterBar search={data.search} searchLabel="Search by name, email, role, or state" />

	{#if data.staff.ok}
		{#if data.staff.value.total === 0}
			<FeedbackState
				kind="empty"
				title="No staff accounts found"
				description={data.search ? "No staff account matches the search." : "Staff accounts will appear here after you invite someone."}
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Name</TableHead>
							<TableHead>Email</TableHead>
							<TableHead>Role</TableHead>
							<TableHead>Scope</TableHead>
							<TableHead>State</TableHead>
							<TableHead>Deactivated on</TableHead>
							<TableHead><span class="sr-only">Action</span></TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.staff.value.rows as person (person.id)}
							<TableRow>
								<TableCell class="font-medium">{person.name}</TableCell>
								<TableCell>{person.email}</TableCell>
								<TableCell><StatusBadge label={formatStatus(person.role)} tone="neutral" /></TableCell>
								<TableCell>{person.scopeType ? `${formatStatus(person.scopeType)} · ${person.scopeId ?? "Not set"}` : "Not set"}</TableCell>
								<TableCell><StatusBadge label={formatStatus(person.state)} /></TableCell>
								<TableCell>{formatDate(person.deactivatedAt)}</TableCell>
								<TableCell>
									{#if person.id !== data.currentUserId}
										{#if person.state === "deactivated"}
											<ConfirmAction
												action="?/reactivate"
												label="Reactivate"
												title="Reactivate this staff account?"
												description={`${person.name} can sign in again after reactivation.`}
												submitLabel="Reactivate"
												fields={{ userId: person.id }}
											/>
										{:else}
											<ConfirmAction
												action="?/deactivate"
												label="Deactivate"
												title="Deactivate this staff account?"
												description={`${person.name} cannot sign in while the account is deactivated.`}
												submitLabel="Deactivate"
												fields={{ userId: person.id }}
												reasonLabel="Reason"
												reasonRequired
												variant="destructive"
											/>
										{/if}
									{:else}
										<span class="text-sm text-muted-foreground">You</span>
									{/if}
								</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>

			<Pager basePath="/admin/staff" search={data.search} page={data.staff.value.page} pageCount={data.staff.value.pageCount} />
		{/if}
	{:else}
		<FeedbackState kind="error" title="Staff accounts did not load" description={data.staff.message} href="/admin/staff" actionLabel="Retry" />
	{/if}

	<section id="access-exceptions" aria-labelledby="access-exceptions-title" class="flex scroll-mt-6 flex-col gap-4">
		<div>
			<h2 id="access-exceptions-title" class="text-base font-semibold">Access exceptions</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Deactivated advisers and company managers cannot sign in. Reactivate an account, or move the work it holds to a new owner.
			</p>
		</div>

		{#if data.staff.ok}
			{#if data.exceptions.length === 0}
				<FeedbackState kind="empty" title="No access exceptions" description="No deactivated adviser or company manager holds access." />
			{:else}
				<div class="overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>Email</TableHead>
								<TableHead>Role</TableHead>
								<TableHead>Deactivated on</TableHead>
								<TableHead><span class="sr-only">Action</span></TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.exceptions as person (person.id)}
								<TableRow>
									<TableCell class="font-medium">{person.name}</TableCell>
									<TableCell>{person.email}</TableCell>
									<TableCell><StatusBadge label={formatStatus(person.role)} tone="neutral" /></TableCell>
									<TableCell>{formatDate(person.deactivatedAt)}</TableCell>
									<TableCell>
										<ConfirmAction
											action="?/reactivate"
											label="Reactivate"
											title="Reactivate this staff account?"
											description={`${person.name} can sign in again after reactivation.`}
											submitLabel="Reactivate"
											fields={{ userId: person.id }}
										/>
									</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>
			{/if}
		{/if}
	</section>
</div>

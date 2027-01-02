<script lang="ts">
	import { resolve } from "$app/paths";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import Pager from "#lib/components/shared/pager.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	const loaded = $derived(await data.deferred);
	let selectedStatus = $derived(data.status);

	const toneOf = (status: string) => {
		if (status === "verified") {
			return "success" as const;
		}

		if (status === "rejected") {
			return "danger" as const;
		}

		if (status === "pending_verification" || status === "needs_revision") {
			return "warning" as const;
		}

		return "neutral" as const;
	};

	const activityLabel = (value: string | null) => {
		if (value === null) {
			return "No recruitment activity yet";
		}

		return new Intl.DateTimeFormat("en-PH", {
			dateStyle: "medium",
			timeStyle: "short",
			timeZone: "Asia/Manila",
		}).format(new Date(value));
	};

	const statusLabel = (status: string) => {
		const match = Object.entries(data.statusLabels).find(
			([key]) => key === status
		);

		return match?.[1] ?? status;
	};
</script>

<svelte:head>
	<title>Company directory · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Company directory"
		description="Review company eligibility states, last recruitment activity, and archive or restore companies."
		icon={ShieldCheckIcon}
	>
		<Button href={resolve("auditor")} variant="outline">Back to home</Button>
	</PageHeader>

		<form class="flex flex-wrap items-end gap-3" method="GET">
			<Field class="min-w-64 flex-1">
				<FieldLabel for="company-search">Search companies (optional)</FieldLabel>
				<Input
					id="company-search"
					name="search"
					placeholder="Company name"
					value={data.search}
				/>
			</Field>
			<Field class="min-w-48">
				<FieldLabel for="company-status">Status (optional)</FieldLabel>
				<Select.Root
					type="single"
					name="status"
					bind:value={selectedStatus}
					items={[{ label: "All statuses", value: "all" }, ...data.statusOptions]}
				>
					<Select.Trigger id="company-status" class="h-9 w-full justify-between">
						<Select.Value placeholder="All statuses" />
					</Select.Trigger>
					<Select.Content>
						<Select.Group>
							<Select.Item value="all" label="All statuses">All statuses</Select.Item>
							{#each data.statusOptions as option (option.value)}
								<Select.Item value={option.value} label={option.label}>
									{option.label}
								</Select.Item>
							{/each}
						</Select.Group>
					</Select.Content>
				</Select.Root>
			</Field>
			<Button type="submit">
				<HugeiconsIcon icon={Search01Icon} class="size-4" aria-hidden="true" />
				Filter
			</Button>
		</form>

		{#if !loaded.companies.ok}
			<FeedbackState
				kind="error"
				title="Could not load companies"
				description={loaded.companies.message}
			/>
		{:else if loaded.companies.value.total === 0}
			<FeedbackState
				kind="empty"
				title="No companies match these filters"
				description="Try a different search term or status filter."
			/>
		{:else}
			<div class="grid gap-3">
				{#each loaded.companies.value.rows as company (company.id)}
					<Card>
						<CardHeader>
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div class="flex min-w-0 items-start gap-3">
									<span
										class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
										aria-hidden="true"
									>
										<HugeiconsIcon
											icon={Building02Icon}
											class="size-4"
											aria-hidden="true"
										/>
									</span>
									<div class="min-w-0">
										<h2 class="text-lg leading-6 font-semibold">{company.name}</h2>
										<p class="text-sm text-muted-foreground">
											Last recruitment activity: {activityLabel(
												company.lastRecruitmentActivityAt
											)}
										</p>
									</div>
								</div>
								<StatusBadge
									label={statusLabel(company.status)}
									tone={toneOf(company.status)}
								/>
							</div>
						</CardHeader>
						<CardContent class="flex flex-wrap items-end justify-between gap-3">
							<div class="min-w-0 text-sm text-muted-foreground">
								{#if company.status === "archived" && company.archiveReason}
									<p>Archive reason: {company.archiveReason}</p>
								{/if}
								{#if company.statusReason}
									<p>Status reason: {company.statusReason}</p>
								{/if}
							</div>
							<Button
								href={`${resolve("auditor/companies")}/${company.id}`}
								aria-label={`Open ${company.name}`}
								variant="outline"
							>
								Open company
							</Button>
						</CardContent>
					</Card>
				{/each}
			</div>
			<Pager
				basePath="/auditor/companies"
				search={data.search}
				status={data.status === "all" ? "" : data.status}
				page={loaded.companies.value.page}
				pageCount={loaded.companies.value.pageCount}
				size={loaded.companies.value.size}
			/>
		{/if}
	</div>

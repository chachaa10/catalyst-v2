<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import { untrack } from "svelte";
	import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { RequestListRead } from "@catalyst-v2/core/requests";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FormField from "#lib/components/shared/form-field.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { formatStudentDateTime, studentStatusLabel } from "#lib/features/student/format.ts";

	import { requestDetailHref, requestFiltersHref, requestKindFilterOptions, requestStatusTabOptions, requestStatusTone } from './helpers.ts';
import type { RequestFilters } from './helpers.ts';

	interface Props {
		filters: RequestFilters;
		page: RequestListRead;
	}

	let { filters, page }: Props = $props();

	let kind = $state<string>(untrack(() => filters.kind));

	$effect(() => {
		const { kind: nextKind } = filters;
		kind = nextKind;
	});

	const id = $props.id();
</script>

<div class="flex flex-col gap-4">
	<nav aria-label="Request status" class="flex flex-wrap gap-x-4 gap-y-1 border-b border-border">
		{#each requestStatusTabOptions as tab (tab.key)}
			{@const count =
				tab.key === "all"
					? page.counts.all
					: tab.key === "open"
						? page.counts.open
						: page.counts.closed}
			<a
				href={resolve(toAppPath(requestFiltersHref(filters, { status: tab.key })))}
				aria-current={filters.status === tab.key ? "page" : undefined}
				class="inline-flex h-10 items-center gap-1 border-b-2 px-1 text-sm no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 {filters.status ===
				tab.key
					? 'border-state-info-ink bg-state-info-soft font-semibold text-foreground'
					: 'border-transparent text-muted-foreground hover:text-foreground'}"
			>
				{tab.label}
				<span class="text-xs tabular-nums">({count})</span>
			</a>
		{/each}
	</nav>

	<form method="GET" action="/student/requests" novalidate class="flex flex-col gap-3">
		{#if filters.status !== "all"}
			<input type="hidden" name="status" value={filters.status} />
		{/if}
		<Field.FieldGroup class="gap-3 sm:grid-cols-[minmax(0,280px)_auto] sm:items-end">
			<FormField id={`${id}-kind`} label="Request type" optional>
				{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
					<NativeSelect.Root
						id={fieldId}
						name="type"
						bind:value={kind}
						class="w-full min-h-11"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					>
						{#each requestKindFilterOptions as option (option.value)}
							<NativeSelect.Option value={option.value}>
								{option.label}
							</NativeSelect.Option>
						{/each}
					</NativeSelect.Root>
				{/snippet}
			</FormField>
			<div class="flex flex-wrap items-center gap-2">
				<Button type="submit" variant="outline" class="min-h-11">
					<HugeiconsIcon
						icon={Search01Icon}
						data-icon="inline-start"
						aria-hidden="true"
					/>
					Apply filters
				</Button>
				<Button href="/student/requests" variant="ghost" class="min-h-11">
					Clear filters
				</Button>
			</div>
		</Field.FieldGroup>
	</form>

	<p class="text-sm text-muted-foreground tabular-nums" aria-live="polite">
		{page.items.length} of {page.total}
		{page.total === 1 ? "request" : "requests"} · newest first
	</p>

	{#if page.items.length === 0}
		{#if page.total === 0}
			<FeedbackState
				kind="empty"
				title="No requests yet"
				description="Start a placement change, account correction or confidential concern."
				href="/student/requests/new"
				actionLabel="New request"
			/>
		{:else}
			<FeedbackState
				kind="empty"
				title="No requests match these filters"
				description="Clear the filters to see all of your requests."
				href="/student/requests"
				actionLabel="Clear filters"
			/>
		{/if}
	{:else}
		<ul class="flex flex-col gap-3">
			{#each page.items as row (row.kind + ":" + row.id)}
				<li
					class="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30"
				>
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="flex flex-wrap items-center gap-2">
							<Badge variant="secondary">{row.typeLabel}</Badge>
							<StatusBadge
								label={row.statusLabel}
								tone={requestStatusTone(row.kind, row.status)}
							/>
						</div>
						<span class="text-xs text-muted-foreground tabular-nums">
							Submitted {formatStudentDateTime(row.createdAt)}
						</span>
					</div>

					<h2 class="mt-2 text-base leading-6 font-semibold break-words">
						<a
							href={resolve(toAppPath(requestDetailHref(row.detailHref, filters)))}
							class="rounded-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
						>
							{row.title}
						</a>
					</h2>
					<p class="mt-1 text-sm break-words text-muted-foreground">
						{row.contextLabel}
					</p>

					<div
						class="mt-3 flex flex-col gap-1.5 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4"
					>
						<span>
							Responsible office:
							<span class="text-foreground">{row.office}</span>
						</span>
						<span>
							Reference
							<span class="font-mono break-all text-foreground">{row.reference}</span>
						</span>
						{#if row.thread}
							<a
								href={resolve(toAppPath(`/student/inbox/${encodeURIComponent(row.thread.slug)}`))}
								class="inline-flex min-h-8 items-center gap-1.5 rounded-md font-medium text-state-info-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
							>
								<HugeiconsIcon
									icon={Message01Icon}
									class="size-3.5 shrink-0"
									aria-hidden="true"
								/>
								Open conversation ({studentStatusLabel(row.thread.status)})
							</a>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

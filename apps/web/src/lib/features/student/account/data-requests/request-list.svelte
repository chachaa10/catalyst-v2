<script lang="ts">
	import type { DataRequestRow } from "@catalyst-v2/core/reporting";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import {
		dataRequestStatusLabel,
		dataRequestStatusTone,
		dataRequestTypeLabel,
	} from "./helpers.ts";

	interface Props {
		items: DataRequestRow[];
	}

	let { items }: Props = $props();
</script>

<div class="flex flex-col gap-4">
	<p class="text-sm text-muted-foreground">
		{items.length} {items.length === 1 ? "request" : "requests"} · newest first
	</p>

	{#if items.length === 0}
		<FeedbackState
			kind="empty"
			title="No data requests yet"
			description="Submit a request to ask the school for access, correction, erasure, objection, portability or consent withdrawal."
		/>
	{:else}
		<ul class="flex flex-col gap-3">
			{#each items as row (row.id)}
				<li class="rounded-xl border border-border bg-card p-4">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="flex flex-wrap items-center gap-2">
							<Badge variant="secondary">{dataRequestTypeLabel(row.type)}</Badge>
							<StatusBadge
								label={dataRequestStatusLabel(row.status)}
								tone={dataRequestStatusTone(row.status)}
							/>
							{#if row.overdue}
								<StatusBadge label="Past target" tone="warning" />
							{/if}
						</div>
						<span class="text-xs text-muted-foreground tabular-nums">
							Submitted {formatStudentDateTime(row.createdAt)}
						</span>
					</div>

					<p class="mt-3 text-sm leading-6 break-words whitespace-pre-wrap text-foreground">
						{row.details}
					</p>

					<p class="mt-2 text-xs text-muted-foreground">
						Reference
						<span class="font-mono break-all text-foreground">{row.id}</span>
					</p>

					{#if row.decidedAt !== null || row.decision !== null}
						<div class="mt-3 flex flex-col gap-1 border-t border-border pt-3">
							{#if row.decidedAt !== null}
								<p class="text-xs text-muted-foreground">
									Decided {formatStudentDateTime(row.decidedAt)}
									{#if row.decidedByName !== null}
										by {row.decidedByName}
									{/if}
								</p>
							{/if}
							{#if row.decision !== null}
								<p class="text-sm break-words text-muted-foreground">
									<span class="font-medium text-foreground">Decision reason:</span>
									{row.decision}
								</p>
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

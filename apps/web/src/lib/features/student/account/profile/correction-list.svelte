<script lang="ts">
	import type { AccountCorrectionRow } from "@catalyst-v2/core/students";

	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatStudentDateTime, studentStatusLabel } from "#lib/features/student/format.ts";

	import { correctionTone, displayValue, previewValue, protectedFieldLabels } from "./helpers.ts";

	interface Props {
		corrections: readonly AccountCorrectionRow[];
	}

	let { corrections }: Props = $props();
</script>

<div class="flex flex-col gap-3">
	{#if corrections.length === 0}
		<p class="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
			No correction requests yet. Current values stay in effect until Admin approves a request.
		</p>
	{:else}
		<ul class="flex flex-col gap-3">
			{#each corrections as row (row.id)}
				<li class="rounded-lg border border-border bg-card px-3 py-3">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="flex flex-wrap items-center gap-2">
							<StatusBadge
								label={studentStatusLabel(row.status)}
								tone={correctionTone(row.status)}
							/>
							<span class="text-xs text-muted-foreground">
								Sent {formatStudentDateTime(row.createdAt)}
							</span>
						</div>
						{#if row.reviewedAt}
							<span class="text-xs text-muted-foreground">
								Reviewed {formatStudentDateTime(row.reviewedAt)}
							</span>
						{/if}
					</div>
					<dl class="mt-3 flex flex-col gap-1.5">
						{#each Object.entries(row.proposedChanges) as [field, value] (field)}
							<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
								<dt class="font-medium">{protectedFieldLabels[field] ?? field}</dt>
								<dd class="min-w-0 break-words">
									<span class="text-muted-foreground">
										{previewValue(row.previousValues?.[field] ?? null, 50)}
									</span>
									<span aria-hidden="true" class="mx-1 text-muted-foreground">→</span>
									<span>{previewValue(value, 50)}</span>
								</dd>
							</div>
						{/each}
					</dl>
					<p class="mt-2 text-sm text-muted-foreground">
						<span class="font-medium text-foreground">Reason:</span>
						{row.reason}
					</p>
					{#if row.reviewReason}
						<p class="mt-1 text-sm text-muted-foreground">
							<span class="font-medium text-foreground">Admin response:</span>
							{row.reviewReason}
						</p>
					{/if}
					{#if row.status === "pending" || row.status === "under_review"}
						<p class="mt-2 text-xs text-muted-foreground">
							Current values stay in effect while Admin reviews this request.
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

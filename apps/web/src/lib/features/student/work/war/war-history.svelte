<script lang="ts">
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import Message02Icon from "@hugeicons/core-free-icons/Message02Icon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import {
		formatStudentDate,
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";

	import { historyEventLabel } from "./helpers.ts";
	import type { StudentWarHistoryEntry, WarReportRecord } from "./types.ts";

	interface Props {
		history: readonly StudentWarHistoryEntry[];
		report: WarReportRecord | null;
	}

	let { history, report }: Props = $props();

	const iconFor = (entry: StudentWarHistoryEntry): IconSvgElement => {
		if (entry.action === "weekly_report.record") {
			return CheckmarkCircle01Icon;
		}

		if (entry.action === "weekly_report.return") {
			return Message02Icon;
		}

		if (entry.action === "weekly_report.reject") {
			return Message02Icon;
		}

		if (entry.action.startsWith("weekly_report.draft")) {
			return SaveIcon;
		}

		return File02Icon;
	};

	const actorText = (entry: StudentWarHistoryEntry) => {
		if (entry.actorName !== null && entry.actorName.length > 0) {
			return entry.actorName;
		}

		if (entry.actorRole === "adviser") {
			return "Adviser";
		}

		if (entry.actorRole === "student") {
			return "Student";
		}

		return "System";
	};
</script>

<Card.Root>
	<Card.Header>
		<div class="min-w-0">
			<Card.Title class="text-lg">Review and revision history</Card.Title>
			<Card.Description>
				Submissions, signed files, draft saves, adviser feedback, and decisions stay on
				record. Earlier signed files remain available after a resubmission.
			</Card.Description>
		</div>
	</Card.Header>
	<Card.Content>
		{#if history.length === 0}
			<p class="text-sm text-muted-foreground">
				{#if report === null}
					No report history yet. Saving a draft records the first change here.
				{:else}
					No recorded events yet.
				{/if}
			</p>
		{:else}
			<ol class="flex flex-col gap-4 border-s border-border ps-4">
				{#each history as entry (entry.id)}
					<li class="relative flex flex-col gap-1">
						<span
							aria-hidden="true"
							class="absolute top-1.5 -start-[21px] size-2.5 rounded-full border-2 border-background bg-primary"
						></span>
						<div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
							<p class="flex items-center gap-1.5 text-sm font-semibold text-foreground">
								<HugeiconsIcon
									icon={iconFor(entry)}
									class="size-4 shrink-0 text-muted-foreground"
									aria-hidden="true"
								/>
								{historyEventLabel(entry.action)}
							</p>
							<p class="text-xs text-muted-foreground">
								{formatStudentDateTime(entry.createdAt)}
							</p>
						</div>
						<p class="text-xs text-muted-foreground">
							{actorText(entry)}
							{#if entry.revision !== null}
								· Revision {entry.revision}
							{/if}
						</p>

						{#if entry.changedDays.length > 0}
							<p class="text-sm text-muted-foreground">
								Changed days:
								{entry.changedDays.map((date) => formatStudentDate(date)).join(", ")}
							</p>
						{/if}

						{#if (entry.action === "weekly_report.return" ||
							entry.action === "weekly_report.reject") && entry.reason}
							<p
								class={entry.action === "weekly_report.reject"
									? "text-sm text-state-danger-ink"
									: "text-sm text-state-warning-ink"}
							>
								{entry.reason}
							</p>
						{/if}

						{#if entry.action === "weekly_report.record" && entry.reason}
							<p class="text-sm text-state-success-ink">{entry.reason}</p>
						{/if}

						{#if entry.action === "weekly_report.record" && entry.recordedMinutes !== null}
							<p class="text-sm text-state-success-ink">
								Credited {entry.recordedMinutes} min for the approved week.
							</p>
						{/if}

						{#if entry.documentId !== null}
							<div class="mt-1 flex flex-wrap items-center gap-2">
								<Button
									href={`/student/files/${entry.documentId}`}
									variant="outline"
									size="sm"
									class="min-h-11"
								>
									Download {entry.fileName ?? "signed PDF"}
								</Button>
								{#if entry.contentSha256}
									<span class="font-mono text-[11px] break-all text-muted-foreground">
										Hash {entry.contentSha256}
									</span>
								{/if}
							</div>
						{:else if entry.contentSha256}
							<p class="font-mono text-[11px] break-all text-muted-foreground">
								Version hash {entry.contentSha256}
							</p>
						{/if}
					</li>
				{/each}
			</ol>
		{/if}
	</Card.Content>
</Card.Root>

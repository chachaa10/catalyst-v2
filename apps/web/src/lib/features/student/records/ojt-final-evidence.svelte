<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import { formatFileSize, ojtEvidenceTone } from "./display.ts";
	import type { OjtRecordsDetailView } from "./types.ts";

	interface Props {
		finalEvidence: OjtRecordsDetailView["finalEvidence"];
	}

	let { finalEvidence }: Props = $props();
</script>

<section
	class="rounded-xl border border-border bg-card"
	aria-labelledby="ojt-final-evidence-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
		<div class="min-w-0">
			<h2 id="ojt-final-evidence-heading" class="text-lg font-semibold">
				Final evidence and requirements
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Requirement submissions for this placement, with statuses, adviser
				feedback and files. Completion still requires your adviser.
			</p>
		</div>
		<Button href="/student/requirements" variant="outline" class="min-h-11">
			All requirements
			<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
		</Button>
	</div>

	{#if finalEvidence.length === 0}
		<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
			No requirement submissions are on file for this placement yet.
		</p>
	{:else}
		<ul class="divide-y divide-border border-t border-border">
			{#each finalEvidence as row (row.requirementSlug + "-" + (row.submittedAt ?? "none") + "-" + (row.reviewedAt ?? "none"))}
				<li class="flex flex-col gap-3 px-4 py-4 sm:px-5">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="min-w-0">
							<h3 class="text-sm font-semibold break-words text-foreground">
								{row.requirementName}
							</h3>
							<p class="mt-0.5 text-xs text-muted-foreground">
								{row.stageLabel} · {row.isRequired ? "Required" : "Optional"}
							</p>
						</div>
						<StatusBadge
							label={row.statusLabel}
							tone={ojtEvidenceTone(row.statusKey)}
						/>
					</div>

					<dl class="grid gap-3 text-xs sm:grid-cols-2">
						<div class="min-w-0">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Submitted
							</dt>
							<dd class="mt-0.5 break-words text-foreground">
								{row.submittedAt === null
									? "Not recorded"
									: formatStudentDateTime(row.submittedAt)}
							</dd>
						</div>
						<div class="min-w-0">
							<dt class="font-medium tracking-wide text-muted-foreground uppercase">
								Reviewed
							</dt>
							<dd class="mt-0.5 break-words text-foreground">
								{row.reviewedAt === null
									? "Not recorded"
									: formatStudentDateTime(row.reviewedAt)}
							</dd>
						</div>
					</dl>

					{#if row.feedback}
						<p
							class="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-5 break-words text-muted-foreground"
						>
							Adviser feedback: {row.feedback}
						</p>
					{/if}

					<div class="flex flex-wrap items-center gap-3">
						<a
							href={resolve(toAppPath(row.requirementsHref))}
							class="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-primary underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
						>
							Open requirement
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="size-4"
								aria-hidden="true"
							/>
						</a>
						{#if row.file}
							<a
								href={resolve(toAppPath(row.file.href))}
								class="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-foreground underline decoration-border underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
							>
								{row.file.fileName}
								<span class="font-mono text-xs text-muted-foreground">
									({formatFileSize(row.file.sizeBytes)})
								</span>
							</a>
						{:else}
							<span class="text-xs text-muted-foreground">
								No file attached.
							</span>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

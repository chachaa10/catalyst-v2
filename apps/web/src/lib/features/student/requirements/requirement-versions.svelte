<script lang="ts">
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import {
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";

	import { formatBytes } from "./display.ts";
	import type { RequirementDetailView } from "./types.ts";

	interface Props {
		detail: RequirementDetailView;
	}

	let { detail }: Props = $props();

	const versions = $derived(
		detail.versions.toSorted((left, right) => right.versionNo - left.versionNo)
	);
</script>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="requirement-file-heading"
>
	<div>
		<h2 id="requirement-file-heading" class="text-lg font-semibold text-foreground">
			Uploaded file
		</h2>
		<p class="mt-0.5 text-sm text-muted-foreground">
			Preview the current file and review every saved version.
		</p>
	</div>

	{#if detail.currentVersion}
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<p class="text-sm font-medium break-words text-foreground">
					{detail.currentVersion.fileName}
				</p>
				<p class="mt-0.5 font-mono text-xs text-muted-foreground">
					Version {detail.currentVersion.versionNo} · {formatBytes(detail.currentVersion.sizeBytes)}
				</p>
				{#if detail.currentVersion.notes}
					<p class="mt-1.5 text-sm break-words text-muted-foreground">
						{detail.currentVersion.notes}
					</p>
				{/if}
			</div>
			<Button
				href={detail.currentVersion.href}
				variant="outline"
				class="min-h-11 shrink-0"
				target="_blank"
				rel="noopener"
				aria-label={`Preview current file ${detail.currentVersion.fileName}`}
			>
				<HugeiconsIcon
					icon={EyeIcon}
					class="size-4"
					aria-hidden="true"
				/>
				Preview file
			</Button>
		</div>
	{:else}
		<p class="text-sm text-muted-foreground">
			No file has been uploaded for this requirement yet.
		</p>
	{/if}

	{#if versions.length > 0}
		<Separator />
		<div class="flex flex-col gap-2">
			<h3 class="text-sm font-semibold text-foreground">Version history</h3>
			<ol class="divide-y divide-border">
				{#each versions as version (version.versionNo)}
					<li class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
						<div class="min-w-0">
							<div class="flex flex-wrap items-center gap-2">
								<span class="font-mono text-sm font-semibold text-foreground">
									Version {version.versionNo}
								</span>
								{#if version.isCurrent}
									<StatusBadge label="Current" tone="active" />
								{/if}
							</div>
							<p class="mt-1 text-sm font-medium break-words text-foreground">
								{version.fileName}
							</p>
							<p class="mt-0.5 text-xs text-muted-foreground">
								{formatStudentDateTime(version.createdAt)} · {formatBytes(version.sizeBytes)}
							</p>
							{#if version.notes}
								<p class="mt-1.5 text-sm break-words text-muted-foreground">
									{version.notes}
								</p>
							{/if}
						</div>
						<Button
							href={version.href}
							variant="outline"
							class="min-h-11 shrink-0"
							target="_blank"
							rel="noopener"
							aria-label={`Preview version ${version.versionNo} file ${version.fileName}`}
						>
							<HugeiconsIcon
								icon={Download01Icon}
								class="size-4"
								aria-hidden="true"
							/>
							Preview
						</Button>
					</li>
				{/each}
			</ol>
		</div>
	{/if}
</section>

<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";

	import { formatFileSize } from "./display.ts";
	import type { OjtRecordsDetailView } from "./types.ts";

	interface Props {
		signedFiles: OjtRecordsDetailView["signedFiles"];
	}

	let { signedFiles }: Props = $props();

	const weeklyFiles = $derived(
		signedFiles.filter((file) => file.kindLabel === "Weekly report")
	);

	const evidenceFiles = $derived(
		signedFiles.filter((file) => file.kindLabel === "Requirement evidence")
	);
</script>

<section
	class="rounded-xl border border-border bg-card"
	aria-labelledby="ojt-signed-files-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-2 px-4 py-4 sm:px-5">
		<div>
			<h2 id="ojt-signed-files-heading" class="text-lg font-semibold">
				Signed files
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				Signed weekly reports and requirement evidence stored with this
				placement. Each link opens the private file.
			</p>
		</div>
		<span class="shrink-0 font-mono text-xs text-muted-foreground">
			{signedFiles.length} {signedFiles.length === 1 ? "file" : "files"}
		</span>
	</div>

	{#if signedFiles.length === 0}
		<p class="border-t border-border px-4 py-4 text-sm text-muted-foreground sm:px-5">
			No signed files are stored for this placement yet.
		</p>
	{:else}
		<div class="flex flex-col divide-y divide-border border-t border-border">
			{#if weeklyFiles.length > 0}
				<div class="flex flex-col gap-3 px-4 py-4 sm:px-5">
					<h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Weekly reports
					</h3>
					<ul class="flex flex-col gap-3">
						{#each weeklyFiles as file (file.documentId + "-" + file.title)}
							<li class="flex flex-col gap-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-sm font-medium break-words text-foreground">
										{file.title}
									</span>
									<StatusBadge label={file.statusLabel} tone="neutral" />
								</div>
								<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
									<span>{file.kindLabel}</span>
									<span aria-hidden="true">·</span>
									<a
										href={resolve(toAppPath(file.href))}
										class="inline-flex min-h-11 items-center rounded-md text-sm font-medium break-words text-primary underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
									>
										{file.fileName}
									</a>
									<span class="font-mono">
										({formatFileSize(file.sizeBytes)})
									</span>
								</div>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			{#if evidenceFiles.length > 0}
				<div class="flex flex-col gap-3 px-4 py-4 sm:px-5">
					<h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Requirement evidence
					</h3>
					<ul class="flex flex-col gap-3">
						{#each evidenceFiles as file (file.documentId + "-" + file.title)}
							<li class="flex flex-col gap-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="text-sm font-medium break-words text-foreground">
										{file.title}
									</span>
									<StatusBadge label={file.statusLabel} tone="neutral" />
								</div>
								<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
									<span>{file.kindLabel}</span>
									<span aria-hidden="true">·</span>
									<a
										href={resolve(toAppPath(file.href))}
										class="inline-flex min-h-11 items-center rounded-md text-sm font-medium break-words text-primary underline decoration-transparent underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring"
									>
										{file.fileName}
									</a>
									<span class="font-mono">
										({formatFileSize(file.sizeBytes)})
									</span>
								</div>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	{/if}
</section>

<script lang="ts">
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import type { OjtRecordsDetailView } from "./types.ts";

	interface Props {
		certificate: OjtRecordsDetailView["certificate"];
	}

	let { certificate }: Props = $props();
</script>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="ojt-certificate-heading"
>
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="min-w-0">
			<h2 id="ojt-certificate-heading" class="text-lg font-semibold">
				Certificate of completion
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				The company-issued Certificate of Completion is separate from the
				school record summary on this page.
			</p>
		</div>
		{#if certificate}
			<StatusBadge label={certificate.statusLabel} tone="success" />
		{/if}
	</div>

	{#if certificate}
		<div class="flex flex-col gap-3 border-t border-border pt-4">
			<dl class="grid gap-3 text-sm sm:grid-cols-2">
				<div class="min-w-0">
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						Certificate status
					</dt>
					<dd class="mt-1 font-medium break-words text-foreground">
						{certificate.statusLabel}
					</dd>
				</div>
				<div class="min-w-0">
					<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						Reviewed by adviser
					</dt>
					<dd class="mt-1 font-medium break-words text-foreground">
						{certificate.reviewedAt === null
							? "Not recorded"
							: formatStudentDateTime(certificate.reviewedAt)}
					</dd>
				</div>
			</dl>

			{#if certificate.feedback}
				<p
					class="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-5 break-words text-muted-foreground"
				>
					Adviser feedback: {certificate.feedback}
				</p>
			{/if}

			<div class="flex flex-wrap items-center gap-3">
				<Button href={certificate.href} variant="outline" class="min-h-11">
					Open certificate file
				</Button>
				<p class="min-w-0 text-xs break-words text-muted-foreground">
					{certificate.fileName}
				</p>
			</div>
		</div>
	{:else}
		<div class="flex flex-col gap-3 border-t border-border pt-4">
			<p class="text-sm text-muted-foreground">
				No certificate of completion is on file yet.
			</p>
			<div>
				<Button href="/student/requirements" variant="outline" class="min-h-11">
					Go to Requirements
				</Button>
			</div>
		</div>
	{/if}
</section>

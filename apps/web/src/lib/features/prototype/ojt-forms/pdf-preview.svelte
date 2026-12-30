<script lang="ts">
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import FileUploadIcon from "@hugeicons/core-free-icons/FileUploadIcon";
	import PrinterIcon from "@hugeicons/core-free-icons/PrinterIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { cn } from "#lib/utils.js";

	import type { FormMeta } from "./meta.ts";
	import { formatUploadSize, formatWhen } from "./meta.ts";
	import type { OjtFormDef } from "./schema.ts";

	interface Props {
		error: string | null;
		form: OjtFormDef;
		loading: boolean;
		meta: FormMeta;
		onChangeMode: (mode: "uploaded" | "working") => void;
		onDownload: () => void;
		onPrint: () => void;
		onRetry: () => void;
		onUpload: () => void;
		pdfPageCount: number | null;
		pdfUrl: string | null;
		previewMode: "uploaded" | "working";
		signedCopyAvailable: boolean;
	}

	let {
		error,
		form,
		loading,
		meta,
		onChangeMode,
		onDownload,
		onPrint,
		onRetry,
		onUpload,
		pdfPageCount,
		pdfUrl,
		previewMode,
		signedCopyAvailable,
	}: Props = $props();

	const uploaded = $derived(meta.uploaded);

	const previewSrc = $derived(
		pdfUrl === null ? null : `${pdfUrl}#toolbar=0&navpanes=0&view=FitH`
	);

	const pageLabel = $derived(
		pdfPageCount === null
			? "Letter · 8.5 × 11 in"
			: `${pdfPageCount} ${pdfPageCount === 1 ? "page" : "pages"} · Letter 8.5 × 11 in`
	);
</script>

<section class="flex min-h-0 flex-col bg-muted/25" aria-label="PDF preview and actions">
	<div class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-3">
		<div class="flex min-w-0 flex-wrap items-center gap-2">
			<p class="text-sm font-semibold">PDF preview</p>
			<Badge variant="secondary" class="bg-state-neutral-soft text-state-neutral-ink">
				Read-only
			</Badge>
			<Badge variant="outline" class="font-normal text-muted-foreground">
				{pageLabel}
			</Badge>
			{#if previewMode === "uploaded" && signedCopyAvailable}
				<Badge variant="secondary" class="bg-state-success-soft text-state-success-ink">
					Signed copy
				</Badge>
			{/if}
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<Button type="button" variant="outline" size="sm" class="h-9" onclick={onUpload}>
				<HugeiconsIcon icon={FileUploadIcon} class="size-4" data-icon="inline-start" aria-hidden="true" />
				Upload signed copy
			</Button>
			<Button type="button" variant="outline" size="sm" class="h-9" onclick={onPrint} disabled={loading || error !== null}>
				<HugeiconsIcon icon={PrinterIcon} class="size-4" data-icon="inline-start" aria-hidden="true" />
				Print
			</Button>
			<Button type="button" size="sm" class="h-9" onclick={onDownload} disabled={loading || error !== null}>
				<HugeiconsIcon icon={Download01Icon} class="size-4" data-icon="inline-start" aria-hidden="true" />
				Download PDF
			</Button>
		</div>
	</div>

	{#if uploaded}
		<div class="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-border bg-card px-4 py-2 text-[11px]">
			<HugeiconsIcon
				icon={CheckmarkCircle02Icon}
				class="size-3.5 shrink-0 text-state-success-ink"
				aria-hidden="true"
			/>
			<span class="font-medium text-state-success-ink">Signed copy on file</span>
			<span class="min-w-0 max-w-full truncate text-muted-foreground">
				{uploaded?.fileName}
			</span>
			{#if uploaded}
				<span class="text-muted-foreground">
					· {formatUploadSize(uploaded.size)} · {uploaded.kind === "scan" ? "Scanned copy" : `${uploaded.fieldCount} answers embedded`} · {formatWhen(uploaded.uploadedAt)}
				</span>
			{/if}

			{#if signedCopyAvailable}
				<div class="ms-auto flex items-center gap-0.5 rounded-lg border border-border bg-muted/40 p-0.5">
					<Button
						type="button"
						variant={previewMode === "working" ? "secondary" : "ghost"}
						size="xs"
						class="h-6 rounded-md px-2 text-[11px]"
						aria-pressed={previewMode === "working"}
						onclick={() => onChangeMode("working")}
					>
						Working copy
					</Button>
					<Button
						type="button"
						variant={previewMode === "uploaded" ? "secondary" : "ghost"}
						size="xs"
						class="h-6 rounded-md px-2 text-[11px]"
						aria-pressed={previewMode === "uploaded"}
						onclick={() => onChangeMode("uploaded")}
					>
						Signed copy
					</Button>
				</div>
			{:else}
				<span class="ms-auto text-muted-foreground">
					Upload the file again to preview it this session.
				</span>
			{/if}
		</div>
	{/if}

	<div class="relative min-h-[520px] flex-1 overflow-hidden bg-muted/35 p-3 sm:p-4 lg:min-h-0">
		{#if error !== null}
			<div class="flex h-full items-center justify-center">
				<Alert.Root variant="destructive" class="max-w-md bg-card p-4">
					<Alert.Title>We could not build the PDF</Alert.Title>
					<Alert.Description>{error}</Alert.Description>
					<Button type="button" variant="outline" size="sm" class="mt-3 w-fit" onclick={onRetry}>
						Try again
					</Button>
				</Alert.Root>
			</div>
		{:else if previewSrc === null}
			<div class="flex h-full items-center justify-center">
				<div class="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
					<Spinner class="size-3.5" aria-label="Building PDF preview" />
					Building preview for {form.shortTitle}…
				</div>
			</div>
		{:else}
			<div class="mx-auto h-full min-h-[520px] w-full max-w-[840px] overflow-hidden rounded-lg bg-card shadow-sm ring-1 ring-border">
				<iframe
					title={`${form.title} PDF preview`}
					src={previewSrc}
					class="h-full min-h-[520px] w-full border-0 bg-card"
				></iframe>
			</div>

			{#if loading}
				<div class="pointer-events-none absolute inset-3 flex items-start justify-center sm:inset-4">
					<div class="mt-3 flex items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm backdrop-blur">
						<Spinner class="size-3" aria-label="Updating PDF preview" />
						Updating preview…
					</div>
				</div>
			{/if}
		{/if}
	</div>

	<div class="hidden items-center justify-between gap-3 border-t border-border bg-card px-4 py-2 text-[11px] text-muted-foreground sm:flex">
		<p class="flex items-center gap-1.5">
			<span class={cn("size-1.5 rounded-full", loading ? "bg-state-warning-ink" : "bg-state-success-ink")}></span>
			{loading ? "Rebuilding preview as you type" : "Preview matches your current answers"}
		</p>
		<p>Downloads and prints omit input labels.</p>
	</div>
</section>

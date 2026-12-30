<script lang="ts">
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import FileUploadIcon from "@hugeicons/core-free-icons/FileUploadIcon";
	import Pdf02Icon from "@hugeicons/core-free-icons/Pdf02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { cn } from "#lib/utils.js";

	import { formById } from "./catalog.ts";
	import { formatUploadSize } from "./meta.ts";
	import type { UploadedPdfAnalysis } from "./pdf-read.ts";
	import { analyzeUploadedPdf } from "./pdf-read.ts";
	import type { OjtFormDef } from "./schema.ts";
	import type { UploadConfirmation } from "./upload-confirm.ts";

	interface Props {
		forms: OjtFormDef[];
		initialFormId: string;
		onConfirm: (result: UploadConfirmation) => void;
		open?: boolean;
	}

	let {
		forms,
		initialFormId,
		onConfirm,
		open = $bindable(false),
	}: Props = $props();

	type Step = "analyzing" | "error" | "pick" | "review";

	let step = $state<Step>("pick");
	let analysis = $state<UploadedPdfAnalysis | null>(null);
	let fileBytes = $state.raw<Uint8Array | null>(null);
	let fileName = $state("");
	let fileSize = $state(0);
	let errorMessage = $state("");
	let scanFormId = $state("");
	let dragActive = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);
	let analysisToken = 0;

	const resetState = (nextFormId: string) => {
		step = "pick";
		analysis = null;
		fileBytes = null;
		fileName = "";
		fileSize = 0;
		errorMessage = "";
		scanFormId = nextFormId;
		dragActive = false;
		analysisToken += 1;

		if (fileInput !== null) {
			fileInput.value = "";
		}
	};

	$effect(() => {
		if (open) {
			resetState(initialFormId);
		}
	});

	const matchedForm = $derived(
		analysis?.kind === "generated" && analysis.formId !== null
			? formById(analysis.formId)
			: undefined
	);

	const scanForm = $derived(formById(scanFormId));

	const openFilePicker = () => {
		if (fileInput === null) {
			return;
		}

		fileInput.value = "";
		fileInput.click();
	};

	const analyzeFile = async (file: File) => {
		analysisToken += 1;
		const token = analysisToken;

		const isPdf =
			file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

		if (!isPdf) {
			step = "error";
			errorMessage = "Choose a PDF file. Photos of signed forms are not supported in this prototype.";

			return;
		}

		if (file.size > 20 * 1024 * 1024) {
			step = "error";
			errorMessage = "This PDF is larger than 20 MB. Compress it or scan at a lower resolution.";

			return;
		}

		fileName = file.name;
		fileSize = file.size;
		step = "analyzing";
		errorMessage = "";

		try {
			const bytes = new Uint8Array(await file.arrayBuffer());
			const result = await analyzeUploadedPdf(bytes, file.name);

			if (token !== analysisToken) {
				return;
			}

			analysis = result;
			fileBytes = bytes;
			scanFormId = result.formId ?? initialFormId;
			step = "review";
		} catch (error) {
			if (token !== analysisToken) {
				return;
			}

			step = "error";
			errorMessage =
				error instanceof Error
					? error.message
					: "We could not read this PDF. Export it again and retry.";
		}
	};

	const handleFileInput = (event: Event) => {
		const target = event.currentTarget;

		if (!(target instanceof HTMLInputElement)) {
			return;
		}

		const file = target.files?.[0];

		if (file !== undefined) {
			void analyzeFile(file);
		}
	};

	const handleDrop = (event: DragEvent) => {
		event.preventDefault();
		dragActive = false;
		const file = event.dataTransfer?.files[0];

		if (file !== undefined) {
			void analyzeFile(file);
		}
	};

	const handleDragOver = (event: DragEvent) => {
		event.preventDefault();
		dragActive = true;
	};

	const confirm = () => {
		if (analysis === null || fileBytes === null) {
			return;
		}

		const matchedFormId =
			analysis.kind === "generated" ? analysis.formId : scanFormId;

		if (matchedFormId === null || formById(matchedFormId) === undefined) {
			errorMessage = "Choose which form this signed copy belongs to.";

			return;
		}

		onConfirm({
			analysis,
			bytes: fileBytes,
			fileName,
			fileSize,
			matchedFormId,
		});
		open = false;
	};

	const confirmLabel = $derived.by(() => {
		if (step !== "review" || analysis === null) {
			return "";
		}

		if (analysis.kind === "scan") {
			return scanForm === undefined
				? "Attach signed copy"
				: `Attach to ${scanForm.number} ${scanForm.shortTitle}`;
		}

		return "Attach and mark uploaded";
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay />
		<Dialog.Content class="sm:max-w-lg">
			<Dialog.Header>
				<Dialog.Title>Upload signed copy</Dialog.Title>
				<Dialog.Description>
					Attach the signed copy of the PDF you downloaded. Answers change only in the web
					form. This upload attaches the signed file.
				</Dialog.Description>
			</Dialog.Header>

			<Input
				bind:ref={fileInput}
				type="file"
				accept="application/pdf,.pdf"
				class="sr-only"
				aria-hidden="true"
				tabindex={-1}
				onchange={handleFileInput}
			/>

			{#if step === "pick"}
				<div class="flex flex-col gap-3">
					<Button
						type="button"
						variant="outline"
						class={cn(
							"h-auto w-full flex-col gap-2 rounded-xl border-dashed px-5 py-7 text-center whitespace-normal",
							dragActive && "border-primary bg-primary/5"
						)}
						onclick={openFilePicker}
						ondragover={handleDragOver}
						ondragleave={() => {
							dragActive = false;
						}}
						ondrop={handleDrop}
					>
						<span class="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
							<HugeiconsIcon icon={FileUploadIcon} class="size-5" aria-hidden="true" />
						</span>
						<span class="text-sm font-medium">Choose a PDF or drop it here</span>
						<span class="max-w-xs text-xs leading-5 text-muted-foreground">
							Best result: upload the read-only PDF from this page after signing. Scans
							and printed copies can be attached for review.
						</span>
					</Button>
					<div class="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-[11px] leading-4 text-muted-foreground">
						<HugeiconsIcon icon={Pdf02Icon} class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
						<p>
							Maximum 20 MB. This prototype reads the PDF in the browser. Nothing is
							sent to a server.
						</p>
					</div>
				</div>
			{:else if step === "analyzing"}
				<div class="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-5">
					<Spinner class="size-4 shrink-0" aria-label="Reading PDF" />
					<div class="min-w-0">
						<p class="truncate text-sm font-medium">{fileName}</p>
						<p class="mt-0.5 text-xs text-muted-foreground">
							Reading fields and checking the form type…
						</p>
					</div>
				</div>
			{:else if step === "error"}
				<Alert.Root variant="destructive" class="bg-card">
					<Alert.Title>We could not use that file</Alert.Title>
					<Alert.Description>{errorMessage}</Alert.Description>
				</Alert.Root>
				<div class="flex flex-wrap gap-2">
					<Button type="button" variant="outline" onclick={openFilePicker}>
						Try another PDF
					</Button>
				</div>
			{:else if step === "review" && analysis !== null}
				{#if analysis.kind === "generated" && matchedForm !== undefined}
					<div class="flex flex-col gap-3">
						<div class="flex items-start gap-3 rounded-lg border border-state-success-ink/20 bg-state-success-soft/60 px-3.5 py-3">
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								class="mt-0.5 size-5 shrink-0 text-state-success-ink"
								aria-hidden="true"
							/>
							<div class="min-w-0">
								<p class="text-sm font-semibold text-foreground">
									Matched to {matchedForm.number} · {matchedForm.title}
								</p>
								<p class="mt-0.5 text-xs leading-5 text-muted-foreground">
									{fileName} · {formatUploadSize(fileSize)} · Read-only PDF · {analysis.pageCount}
									{analysis.pageCount === 1 ? "page" : "pages"} · {analysis.fieldCount} answers
									embedded.
								</p>
							</div>
						</div>

						<div class="rounded-lg border border-border bg-muted/30 px-3.5 py-3 text-xs leading-5 text-muted-foreground">
							Answers change only in the web form. This upload attaches the signed file to
							the current web form answers.
						</div>

						{#if matchedForm.id !== initialFormId}
							<p class="text-[11px] leading-4 text-muted-foreground">
								Confirming opens the {matchedForm.shortTitle} form. Its web form answers stay
								as entered.
							</p>
						{/if}
					</div>
				{:else}
					<div class="flex flex-col gap-3">
						<Alert.Root class="border-state-warning-ink/25 bg-state-warning-soft/60">
							<Alert.Title>No document match found</Alert.Title>
							<Alert.Description>
								This looks like a scanned copy. Choose the form it belongs to. The file is
								stored as the signed copy, and web form answers stay unchanged.
							</Alert.Description>
						</Alert.Root>

						<Field.Field>
							<Field.FieldLabel for="upload-scan-form" class="text-xs font-medium">
								Which form is this?
							</Field.FieldLabel>
							<NativeSelect.Root id="upload-scan-form" bind:value={scanFormId} class="w-full">
								{#each forms as form (form.id)}
									<NativeSelect.Option value={form.id}>
										{form.number} · {form.title}
									</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
						</Field.Field>

						<p class="text-[11px] leading-4 text-muted-foreground">
							{fileName} · {formatUploadSize(fileSize)} · {analysis.pageCount} {analysis.pageCount === 1 ? "page" : "pages"}
						</p>
					</div>
				{/if}
			{/if}

			{#if errorMessage.length > 0 && step === "review"}
				<p role="alert" class="text-xs text-destructive">{errorMessage}</p>
			{/if}

			<Dialog.Footer>
				<Button type="button" variant="outline" onclick={() => (open = false)}>
					Cancel
				</Button>
				{#if step === "review" && analysis !== null}
					<Button type="button" onclick={confirm}>
						<HugeiconsIcon
							icon={analysis.kind === "scan" ? FileUploadIcon : CheckmarkCircle02Icon}
							class="size-4"
							data-icon="inline-start"
							aria-hidden="true"
						/>
						{confirmLabel}
					</Button>
				{:else if step === "error"}
					<Button type="button" onclick={openFilePicker}>Choose another PDF</Button>
				{/if}
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

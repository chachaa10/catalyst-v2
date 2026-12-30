<script lang="ts">
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { onDestroy, onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import AppProviders from "#lib/components/app/app-providers.svelte";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";

	import {
		defaultOjtForm,
		formById,
		formFileName,
		ojtForms,
		sampleValues,
	} from "./catalog.ts";
	import FormEditor from "./form-editor.svelte";
	import FormList from "./form-list.svelte";
	import type { FormMeta } from "./meta.ts";
	import { initialMeta } from "./meta.ts";
	import PdfPreview from "./pdf-preview.svelte";
	import { generateFormPdf } from "./pdf-generate.ts";
	import type { FormValues } from "./schema.ts";
	import { clearStoredState, loadStoredState, saveStoredState } from "./storage.ts";
	import type { UploadConfirmation } from "./upload-confirm.ts";
	import UploadDialog from "./upload-dialog.svelte";

	const cloneSamples = () => {
		const samples: Record<string, FormValues> = {};

		for (const form of ojtForms) {
			samples[form.id] = { ...sampleValues.get(form.id) };
		}

		return samples;
	};

	const freshMeta = () => {
		const meta: Record<string, FormMeta> = {};

		for (const form of ojtForms) {
			meta[form.id] = initialMeta();
		}

		return meta;
	};

	const toArrayBuffer = (bytes: Uint8Array) => {
		const buffer = new ArrayBuffer(bytes.byteLength);
		new Uint8Array(buffer).set(bytes);

		return buffer;
	};

	const pdfBlob = (bytes: Uint8Array) =>
		new Blob([toArrayBuffer(bytes)], { type: "application/pdf" });

	let valuesByForm = $state<Record<string, FormValues>>(cloneSamples());
	let metaByForm = $state<Record<string, FormMeta>>(freshMeta());
	let activeId = $state("endorsement");
	let hydrated = $state(false);
	let previewMode = $state<"uploaded" | "working">("working");
	let uploadedBytes = $state.raw<Record<string, Uint8Array>>({});
	let pdfUrl = $state<string | null>(null);
	let pdfPageCount = $state<number | null>(null);
	let pdfLoading = $state(true);
	let pdfError = $state<string | null>(null);
	let retryTick = $state(0);
	let uploadOpen = $state(false);
	let resetFormOpen = $state(false);
	let resetDemoOpen = $state(false);

	let currentObjectUrl: string | null = null;
	let currentDownloadBytes: Uint8Array | null = null;
	let generationToken = 0;

	const activeForm = $derived(formById(activeId) ?? defaultOjtForm);
	const activeValues = $derived(valuesByForm[activeId] ?? {});
	const activeMeta = $derived(metaByForm[activeId] ?? initialMeta());
	const signedCopyAvailable = $derived(uploadedBytes[activeId] !== undefined);

	const uploadedSignedCount = $derived(
		ojtForms.filter((form) => metaByForm[form.id]?.status === "uploaded").length
	);

	const replaceCurrentObjectUrl = (url: string | null) => {
		if (currentObjectUrl !== null) {
			URL.revokeObjectURL(currentObjectUrl);
		}

		currentObjectUrl = url;
		pdfUrl = url;
	};

	onMount(() => {
		const stored = loadStoredState(sampleValues);

		if (stored !== null) {
			const {
				activeId: storedActiveId,
				metaByForm: storedMeta,
				valuesByForm: storedValues,
			} = stored;

			activeId = storedActiveId;
			valuesByForm = storedValues;
			metaByForm = storedMeta;
		}

		hydrated = true;
	});

	onDestroy(() => {
		generationToken += 1;
		replaceCurrentObjectUrl(null);
	});

	$effect(() => {
		if (!hydrated) {
			return;
		}

		saveStoredState({
			activeId,
			metaByForm: $state.snapshot(metaByForm),
			valuesByForm: $state.snapshot(valuesByForm),
		});
	});

	$effect(() => {
		if (!hydrated) {
			return;
		}

		const form = activeForm;
		const values: FormValues = $state.snapshot(valuesByForm[form.id] ?? {});
		const mode = previewMode;
		const signedBytes = uploadedBytes[form.id];
		const uploadedMeta = metaByForm[form.id]?.uploaded;

		if (retryTick < 0) {
			return;
		}

		generationToken += 1;
		const token = generationToken;

		pdfLoading = true;
		pdfError = null;

		const timer = window.setTimeout(() => {
			void (async () => {
				try {
					let previewBytes: Uint8Array;
					let downloadBytes: Uint8Array;
					let pageCount: number;

					if (mode === "uploaded" && signedBytes !== undefined) {
						previewBytes = signedBytes;
						downloadBytes = signedBytes;
						pageCount = uploadedMeta?.pageCount ?? 1;
					} else {
						const [labeled, unlabeled] = await Promise.all([
							generateFormPdf(form, values, { showFieldLabels: true }),
							generateFormPdf(form, values, { showFieldLabels: false }),
						]);

						const {
							bytes: labeledBytes,
							pageCount: labeledPageCount,
						} = labeled;

						const { bytes: unlabeledBytes } = unlabeled;
						previewBytes = labeledBytes;
						downloadBytes = unlabeledBytes;
						pageCount = labeledPageCount;
					}

					if (token !== generationToken) {
						return;
					}

					const url = URL.createObjectURL(pdfBlob(previewBytes));
					currentDownloadBytes = downloadBytes;
					replaceCurrentObjectUrl(url);
					pdfPageCount = pageCount;
					pdfLoading = false;
				} catch {
					if (token !== generationToken) {
						return;
					}

					currentDownloadBytes = null;
					replaceCurrentObjectUrl(null);
					pdfPageCount = null;
					pdfError =
						"We could not build this PDF. Your answers are still saved. Try again or clear the form.";
					pdfLoading = false;
				}
			})();
		}, 220);

		return () => {
			window.clearTimeout(timer);
		};
	});

	const selectForm = (id: string) => {
		if (formById(id) === undefined) {
			return;
		}

		activeId = id;
		previewMode = "working";
		pdfError = null;
	};

	const updateValue = (name: string, value: string) => {
		const current = valuesByForm[activeId] ?? {};
		valuesByForm[activeId] = { ...current, [name]: value };
	};

	const markDownloaded = (id: string) => {
		const current = metaByForm[id] ?? initialMeta();

		if (current.status === "uploaded") {
			return;
		}

		metaByForm[id] = {
			...current,
			downloadedAt: new Date().toISOString(),
			status: "downloaded",
		};
	};

	const downloadCurrent = () => {
		if (currentDownloadBytes === null) {
			return;
		}

		const fileName = formFileName(activeForm, activeValues);
		const url = URL.createObjectURL(pdfBlob(currentDownloadBytes));
		const link = document.createElement("a");
		link.href = url;
		link.download = fileName;
		document.body.append(link);
		link.click();
		link.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 2000);
		markDownloaded(activeForm.id);

		toast.success(`Downloaded ${fileName}`, {
			description: `${pdfPageCount ?? 1} ${pdfPageCount === 1 ? "page" : "pages"} · Read-only PDF without input labels. Print, sign, then upload it back here.`,
		});
	};

	const printCurrent = () => {
		if (currentDownloadBytes === null) {
			return;
		}

		const url = URL.createObjectURL(pdfBlob(currentDownloadBytes));
		const opened = window.open(url, "_blank");

		if (opened === null) {
			URL.revokeObjectURL(url);
			toast.error("The print view was blocked", {
				description: "Allow pop-ups for this page, then press Print again.",
			});

			return;
		}

		window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
		markDownloaded(activeForm.id);

		toast.info("Opened the print view in a new tab", {
			description: "Input labels are omitted. Use the print icon in the PDF viewer or press Ctrl+P, then sign the printed copy in ink.",
		});
	};

	const clearActiveForm = () => {
		const form = activeForm;
		valuesByForm[form.id] = {};
		previewMode = "working";
		resetFormOpen = false;

		toast(`Cleared ${form.shortTitle}`, {
			description: `All answers for ${form.number} are empty. Other forms and signed copies were not changed.`,
		});
	};

	const resetDemo = () => {
		valuesByForm = cloneSamples();
		metaByForm = freshMeta();
		uploadedBytes = {};
		activeId = "endorsement";
		previewMode = "working";
		pdfError = null;
		resetDemoOpen = false;

		clearStoredState();

		toast("Prototype reset to sample data", {
			description: "All eight forms are back to their starting answers and draft status.",
		});
	};

	const handleUploadConfirm = (result: UploadConfirmation) => {
		const targetForm = formById(result.matchedFormId);

		if (targetForm === undefined) {
			return;
		}

		uploadedBytes = {
			...uploadedBytes,
			[targetForm.id]: result.bytes,
		};

		const previous = metaByForm[targetForm.id] ?? initialMeta();
		metaByForm[targetForm.id] = {
			...previous,
			status: "uploaded",
			uploaded: {
				fileName: result.fileName,
				fieldCount: result.analysis.fieldCount,
				kind: result.analysis.kind,
				pageCount: result.analysis.pageCount,
				size: result.fileSize,
				uploadedAt: new Date().toISOString(),
			},
		};

		activeId = targetForm.id;
		previewMode = "working";

		let description = `${result.fileName} is matched to the read-only PDF. Web form answers stay unchanged.`;

		if (result.analysis.kind === "scan") {
			description = `${result.fileName} is saved as a scan for review. Web form answers stay unchanged.`;
		}

		toast.success(`Signed copy attached to ${targetForm.shortTitle}`, {
			description,
		});
	};
</script>

<AppProviders />

<svelte:head>
	<title>OJT forms prototype · Catalyst</title>
	<meta
		name="description"
		content="Prototype for filling, downloading, printing, and uploading La Concepcion College OJT forms."
	/>
</svelte:head>

<div class="min-h-svh bg-background text-foreground">
	<header class="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
		<div class="mx-auto flex h-16 w-full max-w-[1720px] items-center gap-3 px-4 sm:px-6 lg:px-8">
			<a href={resolve("/")} class="flex shrink-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
				<img src="/catalyst-logo.png" alt="" class="size-9 shrink-0 object-contain" />
				<div class="min-w-0">
					<p class="text-[15px] leading-5 font-semibold">Catalyst</p>
					<p class="text-[11px] leading-4 text-muted-foreground">OJT forms prototype</p>
				</div>
			</a>

			<span class="hidden h-5 w-px bg-border sm:block" aria-hidden="true"></span>

			<Badge variant="secondary" class="hidden bg-state-info-soft text-state-info-ink sm:inline-flex">
				Prototype
			</Badge>

			<div class="ms-auto flex items-center gap-2">
				<div class="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] text-muted-foreground md:flex">
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						class="size-3.5 text-state-success-ink"
						aria-hidden="true"
					/>
					<span class="tabular-nums">
						{uploadedSignedCount} of {ojtForms.length} signed copies uploaded
					</span>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					class="h-9"
					onclick={() => {
						resetDemoOpen = true;
					}}
				>
					<HugeiconsIcon icon={RefreshIcon} class="size-3.5" data-icon="inline-start" aria-hidden="true" />
					Reset demo
				</Button>
			</div>
		</div>
	</header>

	<main class="mx-auto flex w-full max-w-[1720px] flex-col px-4 pt-5 pb-6 sm:px-6 lg:px-8">
		<div class="flex flex-col gap-4 pb-5 xl:flex-row xl:items-end xl:justify-between">
			<div class="min-w-0 max-w-3xl">
				<p class="text-[11px] font-semibold tracking-[0.12em] text-primary uppercase">
					Prototype · OJT requirements 1–7
				</p>
				<h1 class="mt-1.5 text-2xl leading-tight font-semibold tracking-tight sm:text-[28px]">
					Fill, print, sign, and upload OJT forms.
				</h1>
				<p class="mt-1.5 max-w-2xl text-[13px] leading-5 text-muted-foreground sm:text-sm sm:leading-6">
					One digital source for the endorsement letter, acceptance form, MOA, SCR, ledger,
					weekly reports, PEF, and narrative. Sample answers are loaded so you can test the
					full loop.
				</p>
			</div>

			<ol class="hidden shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground xl:flex" aria-label="How it works">
				{#each ["Fill in the form", "Download or print", "Sign in ink", "Upload the PDF"] as step, index (step)}
					<li class="flex items-center gap-1.5">
						<span class="flex size-5 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold text-foreground tabular-nums">
							{index + 1}
						</span>
						<span class="whitespace-nowrap">{step}</span>
						{#if index < 3}
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="size-3 text-muted-foreground/60"
								aria-hidden="true"
							/>
						{/if}
					</li>
				{/each}
			</ol>
		</div>

		<div class="grid min-h-0 grid-cols-1 overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:h-[calc(100svh-206px)] lg:min-h-[600px] lg:grid-cols-[248px_minmax(350px,410px)_minmax(0,1fr)]">
			<FormList
				{activeId}
				forms={ojtForms}
				{metaByForm}
				onSelect={selectForm}
			/>

			{#key activeForm.id}
				<FormEditor
					form={activeForm}
					meta={activeMeta}
					onChange={updateValue}
					onResetForm={() => {
						resetFormOpen = true;
					}}
					values={activeValues}
				/>
			{/key}

			<PdfPreview
				error={pdfError}
				form={activeForm}
				loading={pdfLoading}
				meta={activeMeta}
				onChangeMode={(mode) => {
					previewMode = mode;
				}}
				onDownload={downloadCurrent}
				onPrint={printCurrent}
				onRetry={() => {
					retryTick += 1;
				}}
				onUpload={() => {
					uploadOpen = true;
				}}
				pdfPageCount={pdfPageCount}
				pdfUrl={pdfUrl}
				{previewMode}
				{signedCopyAvailable}
			/>
		</div>

		<div class="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[11px] text-muted-foreground">
			<p>
				Prototype only. Answers and upload details save in this browser. Signed PDFs stay in
				this tab.
			</p>
			<p class="font-mono text-[10.5px]">
				US Letter 8.5 × 11 in · {ojtForms.length} forms · {ojtForms.reduce((sum, form) => sum + form.fields.length + form.tables.reduce((tables, table) => tables + table.rows.length * table.columns.filter((column) => column.kind !== "static").length, 0), 0)} web inputs
			</p>
		</div>
	</main>

	<UploadDialog
		bind:open={uploadOpen}
		forms={ojtForms}
		initialFormId={activeId}
		onConfirm={handleUploadConfirm}
	/>

	<AlertDialog.Root bind:open={resetFormOpen}>
		<AlertDialog.Portal>
			<AlertDialog.Overlay />
			<AlertDialog.Content>
				<AlertDialog.Header>
					<AlertDialog.Title>Clear {activeForm.shortTitle}?</AlertDialog.Title>
					<AlertDialog.Description>
						This empties all answers for form {activeForm.number}. Other forms and uploaded signed
						copies stay as they are.
					</AlertDialog.Description>
				</AlertDialog.Header>
				<AlertDialog.Footer>
					<AlertDialog.Cancel>Keep answers</AlertDialog.Cancel>
					<AlertDialog.Action variant="destructive" onclick={clearActiveForm}>
						Clear form
					</AlertDialog.Action>
				</AlertDialog.Footer>
			</AlertDialog.Content>
		</AlertDialog.Portal>
	</AlertDialog.Root>

	<AlertDialog.Root bind:open={resetDemoOpen}>
		<AlertDialog.Portal>
			<AlertDialog.Overlay />
			<AlertDialog.Content>
				<AlertDialog.Header>
					<AlertDialog.Title>Reset the whole prototype?</AlertDialog.Title>
					<AlertDialog.Description>
						This restores the sample answers for all eight forms. It also removes draft
						answers, download history, and signed-copy details from this browser.
					</AlertDialog.Description>
				</AlertDialog.Header>
				<AlertDialog.Footer>
					<AlertDialog.Cancel>Keep my work</AlertDialog.Cancel>
					<AlertDialog.Action variant="destructive" onclick={resetDemo}>
						Reset prototype
					</AlertDialog.Action>
				</AlertDialog.Footer>
			</AlertDialog.Content>
		</AlertDialog.Portal>
	</AlertDialog.Root>
</div>

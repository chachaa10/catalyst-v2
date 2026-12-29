<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";

	interface Props {
		archiveMb: number;
		placementSlug: string;
		documents: {
			documentId: string;
			title: string;
			fileName: string;
			sizeBytes: number;
		}[];
	}

	let { archiveMb, documents, placementSlug }: Props = $props();
	let selected = $state<Record<string, boolean>>({});
	const chosen = $derived(documents.filter((file) => selected[file.documentId]));

	const tooLarge = $derived(
		chosen.length > 100 ||
			chosen.reduce((total, file) => total + file.sizeBytes, 0) > archiveMb * 1024 * 1024,
	);
</script>

<section class="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="supporting-documents">
	<h2 id="supporting-documents" class="text-lg font-semibold">Supporting documents</h2>
	{#if documents.length}
		<p class="text-sm text-muted-foreground">
			Select weekly reports and initial requirements to download together. Select up to 100 documents. Each
			ZIP can contain up to {archiveMb} MB.
		</p>
		<form
			method="GET"
			action={resolve(toAppPath(`/student/narrative/${encodeURIComponent(placementSlug)}/documents`))}
			data-sveltekit-reload
		>
			{#each documents as file (file.documentId)}
				<label class="flex min-h-11 items-center gap-3 border-t py-3 text-sm">
					<Checkbox
						name="document"
						value={file.documentId}
						checked={selected[file.documentId] ?? false}
						onCheckedChange={(checked) => (selected[file.documentId] = checked)}
						aria-label={`${file.title} · ${file.fileName}`}
					/>
					<span class="min-w-0 break-words">{file.title} · {file.fileName}</span>
				</label>
			{/each}
			{#if tooLarge}
				<p role="alert" class="mb-3 text-sm text-destructive">
					Select fewer files to stay within {archiveMb} MB.
				</p>
			{/if}
			<Button type="submit" variant="outline" disabled={!chosen.length || tooLarge}>
				Download selected files ({chosen.length})
			</Button>
		</form>
	{:else}
		<p class="text-sm">No supporting files are available yet.</p>
	{/if}
</section>

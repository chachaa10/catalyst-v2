<script lang="ts">
	import { enhance } from "$app/forms";
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import type { BroadcastRow } from "@catalyst-v2/core/placements";
	import EmailOptions from "#lib/features/broadcast-email.svelte";
	import { settle } from "#lib/settle.ts";

	interface Option {
		id: string;
		label: string;
	}

	type AudienceOption = Option;

	interface FilterOptions {
		programs: Option[];
		sections: {
			id: string;
			label: string;
			programId: string;
			termId: string;
			yearLevel: number;
		}[];
		terms: Option[];
	}

	interface Props {
		archived: BroadcastRow[];
		audiences: AudienceOption[];
		drafts: BroadcastRow[];
		filterOptions: FilterOptions;
		form: null | { message?: string; problem?: string };
		posts: BroadcastRow[];
		scheduled: BroadcastRow[];
	}

	let { archived, audiences, drafts, filterOptions, form, posts, scheduled }: Props = $props();

	let busy = $state(false);
	let editing = $state<BroadcastRow | null>(null);
	let title = $state("");
	let body = $state("");
	let important = $state(false);
	let audience = $state("school");
	let publishAt = $state("");
	let termId = $state("");
	let programId = $state("");
	let sectionId = $state("");
	let yearLevel = $state("");

	const visibleSections = $derived(
		filterOptions.sections.filter(
			(section) =>
				(termId === "" || section.termId === termId) &&
				(programId === "" || section.programId === programId) &&
				(yearLevel === "" || String(section.yearLevel) === yearLevel)
		)
	);

	const isEditingPublished = $derived(editing !== null && editing.status === "published");

	const startEdit = (row: BroadcastRow) => {
		editing = row;
		({ audience, body, important, title } = row);
		publishAt = "";
		termId = row.termId ?? "";
		programId = row.programId ?? "";
		sectionId = row.sectionId ?? "";
		yearLevel = row.yearLevel === null ? "" : String(row.yearLevel);
	};

	const stopEditing = () => {
		editing = null;
		title = "";
		body = "";
		important = false;
		audience = "school";
		publishAt = "";
		termId = "";
		programId = "";
		sectionId = "";
		yearLevel = "";
	};

	const submitForm = () => {
		busy = true;

		return async ({ result, update }: { result: { type: string }; update: (options?: { reset?: boolean }) => Promise<void> }) => {
			const outcome = await settle(() => update({ reset: result.type === "success" }));
			busy = false;

			if (!outcome.ok) {
				throw outcome.error;
			}

			if (result.type === "success") {
				stopEditing();
			}
		};
	};
</script>

<div class="flex w-full max-w-3xl flex-col gap-4">
	{#if form?.problem}
		<p
			role="alert"
			class="rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink"
		>
			{form.problem}
		</p>
	{:else if form?.message}
		<p
			role="status"
			class="rounded-xl border border-state-success-ink/30 bg-state-success-soft px-4 py-3 text-sm text-state-success-ink"
		>
			{form.message}
		</p>
	{/if}

	{#if audiences.length === 0}
		<p class="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
			No active program assignment is available.
		</p>
	{/if}

	{#if audiences.length > 0}
		<form
			class="grid gap-3 rounded-xl border border-border bg-card p-5 shadow-sm"
			method="POST"
			action="?/publish"
			enctype="multipart/form-data"
			use:enhance={submitForm}
		>
			<h2 class="text-lg leading-6 font-semibold">
				{editing ? "Edit announcement" : "Publish announcement"}
			</h2>
			{#if editing}<input type="hidden" name="slug" value={editing.slug} />{/if}

			{#if isEditingPublished}
				<input type="hidden" name="audience" value={editing?.audience ?? audience} />
			{:else}
				<Label for="announcement-audience">Audience</Label>
				<NativeSelect.Root id="announcement-audience" name="audience" bind:value={audience}>
					{#each audiences as option (option.id)}
						<NativeSelect.Option value={option.id}>{option.label}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>

				{#if audience === "students"}
					<div class="grid gap-3 sm:grid-cols-2">
						<div class="grid gap-1">
							<Label for="announcement-term">Academic year and semester (optional)</Label>
							<NativeSelect.Root id="announcement-term" name="termId" bind:value={termId}>
								<NativeSelect.Option value="">All terms</NativeSelect.Option>
								{#each filterOptions.terms as term (term.id)}
									<NativeSelect.Option value={term.id}>{term.label}</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
						</div>
						<div class="grid gap-1">
							<Label for="announcement-program">Program (optional)</Label>
							<NativeSelect.Root id="announcement-program" name="programId" bind:value={programId}>
								<NativeSelect.Option value="">All programs</NativeSelect.Option>
								{#each filterOptions.programs as program (program.id)}
									<NativeSelect.Option value={program.id}>{program.label}</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
						</div>
						<div class="grid gap-1">
							<Label for="announcement-year-level">Year level (optional)</Label>
							<NativeSelect.Root id="announcement-year-level" name="yearLevel" bind:value={yearLevel}>
								<NativeSelect.Option value="">All year levels</NativeSelect.Option>
								<NativeSelect.Option value="3">Year 3</NativeSelect.Option>
								<NativeSelect.Option value="4">Year 4</NativeSelect.Option>
							</NativeSelect.Root>
						</div>
						<div class="grid gap-1">
							<Label for="announcement-section">Section (optional)</Label>
							<NativeSelect.Root id="announcement-section" name="sectionId" bind:value={sectionId}>
								<NativeSelect.Option value="">All sections</NativeSelect.Option>
								{#each visibleSections as section (section.id)}
									<NativeSelect.Option value={section.id}>{section.label}</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
						</div>
					</div>
				{/if}
			{/if}

			<Label for="announcement-title">Title</Label>
			<Input id="announcement-title" name="title" required minlength={3} maxlength={200} bind:value={title} />

			<Label for="announcement-body">Message</Label>
			<Textarea id="announcement-body" name="body" required maxlength={10000} bind:value={body} />

			{#if !isEditingPublished}
				<Label for="announcement-publish-at">Publish at (optional) · Manila time</Label>
				<Input id="announcement-publish-at" type="datetime-local" name="publishAt" bind:value={publishAt} />
			{/if}

			<div class="flex items-center gap-2">
				<input id="announcement-important" type="checkbox" name="important" value="on" bind:checked={important} />
				<Label for="announcement-important">Important (optional) · Email everyone in this audience</Label>
			</div>

			<div class="grid gap-1">
				<Label for="announcement-attachments">Attachments (optional)</Label>
				<Input
					id="announcement-attachments"
					type="file"
					name="attachments"
					multiple
					accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.jpg,.jpeg,.png"
				/>
				<p class="text-xs text-muted-foreground">
					Up to 5 files, 10 MB each. PDF, Office files, CSV, text, JPEG, PNG.
				</p>
			</div>

			{#if editing && editing.files.length > 0}
				<div class="text-sm">
					<p class="font-medium">Existing attachments</p>
					<ul class="mt-1 list-inside list-disc text-muted-foreground">
						{#each editing.files as file (file.fileSlug)}
							<li>{file.fileName}</li>
						{/each}
					</ul>
				</div>
			{/if}

			<div class="flex flex-wrap gap-2">
				{#if isEditingPublished}
					<Button type="submit" disabled={busy} aria-busy={busy}>
						{busy ? "Updating…" : "Update announcement"}
					</Button>
					<Button type="button" variant="outline" onclick={stopEditing}>Done editing</Button>
				{:else}
					<Button type="submit" formaction="?/publish" disabled={busy} aria-busy={busy}>
						{busy ? "Saving…" : editing ? "Update and publish now" : "Publish now"}
					</Button>
					<Button type="submit" formaction="?/schedule" variant="outline" disabled={busy} aria-busy={busy}>
						Schedule announcement
					</Button>
					<Button type="submit" formaction="?/saveDraft" variant="outline" disabled={busy} aria-busy={busy}>
						Save draft
					</Button>
					{#if editing}<Button type="button" variant="outline" onclick={stopEditing}>Done editing</Button>{/if}
				{/if}
			</div>
		</form>
	{/if}

	<EmailOptions />

	<section aria-label="Published announcements" class="flex flex-col gap-3">
		<h2 class="text-lg leading-6 font-semibold">Published announcements</h2>
		{#if posts.length === 0}
			<p class="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
				No published announcements yet.
			</p>
		{:else}
			<ul class="flex flex-col gap-3">
				{#each posts as post (post.slug)}
					<li>
						<article class="grid gap-2 rounded-xl border border-border bg-card p-4 shadow-sm">
							<h3 class="text-base leading-6 font-semibold">
								{post.title}{post.important ? " · Important" : ""}{post.edited ? " · Edited" : ""}
							</h3>
							<p class="text-xs text-muted-foreground">
								{post.audienceLabel} · {new Date(post.publishAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}
							</p>
							<p class="whitespace-pre-wrap">{post.body}</p>
							{#if post.files.length > 0}
								<ul class="list-inside list-disc text-sm text-muted-foreground">
									{#each post.files as file (file.fileSlug)}<li>{file.fileName}</li>{/each}
								</ul>
							{/if}
							<div class="flex flex-wrap gap-2">
								<Button variant="outline" onclick={() => startEdit(post)}>Edit</Button>
								<ConfirmDialog
									action="?/archive"
									description="The announcement moves to the Archive and leaves the published list."
									fields={{ slug: post.slug }}
									label="Archive"
									reasonLabel="Reason"
									reasonRequired
									submitLabel="Archive announcement"
									title="Archive this announcement?"
									triggerVariant="outline"
								/>
							</div>
						</article>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if scheduled.length > 0}
		<section aria-label="Scheduled announcements" class="flex flex-col gap-3">
			<h2 class="text-lg leading-6 font-semibold">Scheduled announcements</h2>
			<ul class="flex flex-col gap-3">
				{#each scheduled as item (item.slug)}
					<li>
						<article class="grid gap-2 rounded-xl border border-border bg-card p-4 shadow-sm">
							<h3 class="text-base leading-6 font-semibold">
								{item.title}{item.important ? " · Important" : ""}
							</h3>
							<p class="text-xs text-muted-foreground">
								{item.audienceLabel} · {new Date(item.publishAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}
							</p>
							<p class="whitespace-pre-wrap">{item.body}</p>
							<div>
								<Button variant="outline" onclick={() => startEdit(item)}>Edit scheduled</Button>
							</div>
						</article>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if drafts.length > 0}
		<section aria-label="Drafts" class="flex flex-col gap-3">
			<h2 class="text-lg leading-6 font-semibold">Drafts</h2>
			<ul class="flex flex-col gap-3">
				{#each drafts as item (item.slug)}
					<li>
						<article class="grid gap-2 rounded-xl border border-border bg-card p-4 shadow-sm">
							<h3 class="text-base leading-6 font-semibold">{item.title}</h3>
							<p class="text-xs text-muted-foreground">{item.audienceLabel} · Draft</p>
							<p class="whitespace-pre-wrap">{item.body}</p>
							<div>
								<Button variant="outline" onclick={() => startEdit(item)}>Edit draft</Button>
							</div>
						</article>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if archived.length > 0}
		<section aria-label="Archived announcements" class="flex flex-col gap-3">
			<h2 class="text-lg leading-6 font-semibold">Archived announcements</h2>
			<ul class="flex flex-col gap-3">
				{#each archived as item (item.slug)}
					<li>
						<article class="grid gap-2 rounded-xl border border-border bg-card p-4 shadow-sm">
							<h3 class="text-base leading-6 font-semibold">{item.title}</h3>
							<p class="text-xs text-muted-foreground">
								{item.audienceLabel} · Archived {item.archivedAt
									? new Date(item.archivedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })
									: ""}
							</p>
							<p class="whitespace-pre-wrap">{item.body}</p>
							{#if item.archiveReason}
								<p class="text-xs text-muted-foreground">Reason: {item.archiveReason}</p>
							{/if}
						</article>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
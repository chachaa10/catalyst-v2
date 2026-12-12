<script lang="ts">
	import type { SchoolDocument } from "./document-content.ts";

	interface Props {
		doc: SchoolDocument;
	}

	let { doc }: Props = $props();
</script>

<article class="mx-auto w-full max-w-3xl px-4 py-10 text-foreground">
	<p class="text-sm font-medium text-muted-foreground">Version {doc.version} · Updated {doc.updated}</p>
	<h1 class="mt-2 text-3xl font-semibold tracking-tight">{doc.title}</h1>
	<p class="mt-3 leading-7 text-muted-foreground">{doc.summary}</p>

	{#each doc.sections as section (section.id)}
		<section class="mt-8">
			<h2 class="text-lg font-semibold">{section.title}</h2>
			{#if section.paragraphs}
				{#each section.paragraphs as paragraph (paragraph.slice(0, 40))}
					<p class="mt-3 leading-7">{paragraph}</p>
				{/each}
			{/if}
			{#if section.bullets}
				<ul class="mt-3 list-disc space-y-1 pl-6 leading-7">
					{#each section.bullets as bullet (bullet)}
						<li>{bullet}</li>
					{/each}
				</ul>
			{/if}
			{#if section.note}
				<p class="mt-3 rounded-md border border-border bg-muted px-3 py-2 text-sm leading-6">
					{#if section.noteLabel}
						<span class="font-medium">{section.noteLabel}: </span>
					{/if}
					{section.note}
				</p>
			{/if}
		</section>
	{/each}
</article>

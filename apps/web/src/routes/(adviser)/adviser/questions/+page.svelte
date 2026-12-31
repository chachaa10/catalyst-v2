<script lang="ts">
	import { enhance } from "$app/forms";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let busy = $state(false);
</script>
<svelte:head><title>Student questions</title></svelte:head>
<div class="mx-auto flex max-w-3xl flex-col gap-5">
	<Button href={resolve(toAppPath("/adviser"))} variant="link" class="self-start px-0">Adviser home</Button>
	<PageHeader title="Student questions" />
	{#if data.thread}
		<Button href={resolve(toAppPath("/adviser/questions"))} variant="outline" class="self-start">All questions</Button>
		<h2 class="text-lg font-semibold">{data.thread.title}</h2>
		{#each data.thread.messages as message (message.id)}
			<article class="rounded-lg border p-4">
				<strong>{message.isOwn ? "You" : message.senderName}</strong>
				<p class="whitespace-pre-wrap break-words">{message.body}</p>
			</article>
		{/each}
		{#if data.thread.canReply}
			{#key data.thread.id}
				<form method="POST" class="flex flex-col gap-3" use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update();
							busy = false;
						};
					}}>
					<Label for="body">Private reply</Label>
					<Textarea id="body" name="body" maxlength={4000} required />
					{#if form?.problem}
						<p role="alert">{form.problem}</p>
					{/if}
					<Button type="submit" disabled={busy} aria-busy={busy} class="self-start">{busy ? "Sending…" : "Send reply"}</Button>
				</form>
			{/key}
		{:else}
			<p>This conversation is closed.</p>
		{/if}
	{:else}
		{#each data.items as item (item.slug)}
			<a class="rounded-lg border p-4 hover:bg-muted" href={resolve(toAppPath(`/adviser/questions?thread=${encodeURIComponent(item.slug)}`))}>
				<strong>{item.participantNames.join(", ")} · {item.title}</strong>
				<p>{item.lastMessagePreview}</p>
			</a>
		{:else}
			<p>No student questions yet.</p>
		{/each}
	{/if}
</div>

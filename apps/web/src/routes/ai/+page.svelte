<script lang="ts">
	import { Chat } from "@ai-sdk/svelte";
	import { createForm } from "@tanstack/svelte-form";
	import { DefaultChatTransport } from "ai";
	import { settle } from "@/lib/settle.ts";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	let chatError = $state<string | null>(null);

	const chat = new Chat({
		onError: (error) => {
			chatError = error.message;
		},
		transport: new DefaultChatTransport({
			api: "/api/ai",
			headers: { "x-chat-session": crypto.randomUUID() },
		}),
	});

	const promptForm = createForm(() => ({
		defaultValues: { prompt: "" },
		onSubmit: ({ value }) => {
			const text = value.prompt.trim();

			if (!text) {
				return;
			}

			chatError = null;
			void chat.sendMessage({ text });
			promptForm.setFieldValue("prompt", "");
		},
	}));

	let messagesEndElement: HTMLDivElement | null = $state(null);

	$effect(() => {
		if (chat.messages.length > 0) {
			setTimeout(() => {
				messagesEndElement?.scrollIntoView({ behavior: "smooth" });
			}, 0);
		}
	});

	const retry = async () => {
		chatError = null

		const result = await settle(async () => {
			await chat.regenerate()
		})

		if (!result.ok) {
			chatError =
				result.error instanceof Error
					? result.error.message
					: String(result.error)
		}
	}
</script>

<div
	class="mx-auto grid h-full w-full max-w-2xl grid-rows-[1fr_auto] overflow-hidden p-4"
>
	<div class="mb-4 space-y-4 overflow-y-auto pb-4">
		{#if chat.messages.length === 0}
			<div class="mt-8 text-center text-neutral-500">
				Ask me anything to get started!
			</div>
		{/if}

		{#each chat.messages as message (message.id)}
			<div
				class="p-3 rounded-lg w-fit max-w-[85%] text-sm md:text-base"
				class:ml-auto={message.role === "user"}
				class:bg-primary={message.role === "user"}
				class:bg-secondary={message.role === "assistant"}
			>
				<p
					class="mb-1 text-sm font-semibold"
					class:text-indigo-600={message.role === "user"}
					class:text-neutral-400={message.role === "assistant"}
				>
					{message.role === "user" ? "You" : "AI Assistant"}
				</p>
				<div class="whitespace-pre-wrap break-words">
					{#each message.parts as part, partIndex (partIndex)}
						{#if part.type === "text"}
							{part.text}
						{/if}
					{/each}
				</div>
			</div>
		{/each}
		{#if chatError}
			<div
				class="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300"
			>
				<p class="mb-1 font-semibold">The assistant failed to answer.</p>
				<p class="break-words font-mono text-xs">{chatError}</p>
				<button
					type="button"
					class="mt-2 rounded bg-red-500/20 px-3 py-1 text-red-100 hover:bg-red-500/30"
					onclick={retry}
				>
					Try again
				</button>
			</div>
		{/if}
		<div bind:this={messagesEndElement}></div>
	</div>

	<form
		action="/ai"
		method="get"
		novalidate
		onsubmit={(event) => {
			event.preventDefault();
			void promptForm.handleSubmit();
		}}
		class="w-full flex items-center space-x-2 pt-2 border-t"
	>
		<promptForm.Field name="prompt">
			{#snippet children(field)}
				<Input
					aria-label="Message"
					autocomplete="off"
					class="flex-1"
					name={field.name}
					onblur={field.handleBlur}
					oninput={(event) => field.handleChange(event.currentTarget.value)}
					onkeydown={(event) => {
						if (event.key === "Enter" && !event.shiftKey) {
							event.preventDefault();
							if (event.isComposing || event.keyCode === 229) return;
							void promptForm.handleSubmit();
						}
					}}
					placeholder="Type your message..."
					value={field.state.value}
				/>
			{/snippet}
		</promptForm.Field>
		<promptForm.Subscribe selector={(state) => state.values.prompt}>
			{#snippet children(prompt)}
				<Button
					type="submit"
					disabled={!prompt.trim()}
					class="size-10"
					aria-label="Send message"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="m22 2-7 20-4-9-9-4Z" />
						<path d="M22 2 11 13" />
					</svg>
				</Button>
			{/snippet}
		</promptForm.Subscribe>
	</form>
</div>

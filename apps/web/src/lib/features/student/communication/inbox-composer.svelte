<script lang="ts">
	import { untrack } from "svelte";
	import { Option, Schema } from "effect";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import { newSendNonce } from "./helpers.ts";
	import type {
		InboxThreadActionData,
	} from "./types.ts";

	const sendSuccessSchema = Schema.Struct({
		sent: Schema.optional(
			Schema.Struct({
				attachmentCount: Schema.Number,
				createdAt: Schema.String,
				duplicate: Schema.Boolean,
				messageId: Schema.String,
				text: Schema.String,
				title: Schema.String,
			})
		),
	});

	interface Props {
		actionData: InboxThreadActionData | undefined;
		sendNonce: string;
		threadSlug: string;
	}

	let { actionData, sendNonce, threadSlug }: Props = $props();

	let body = $state("");
	let nonce = $state(untrack(() => sendNonce));
	let busy = $state(false);
	let fileNames = $state<string[]>([]);
	let fileResetKey = $state(0);
	let lastThread = $state(untrack(() => threadSlug));

	const id = $props.id();

	$effect(() => {
		if (threadSlug !== lastThread) {
			lastThread = threadSlug;
			body = "";
			nonce = newSendNonce();
			busy = false;
			fileNames = [];
			fileResetKey += 1;
		}
	});

	const sendError = $derived(
		actionData?.intent === "send" ? actionData.error : undefined
	);

	const bodyError = $derived(
		actionData?.intent === "send" ? actionData.fieldErrors?.["body"] : undefined
	);

	const attachmentsError = $derived(
		actionData?.intent === "send"
			? actionData.fieldErrors?.["attachments"]
			: undefined
	);

	const handleFiles = (event: Event) => {
		const input = event.currentTarget;

		if (input instanceof HTMLInputElement && input.files !== null) {
			fileNames = [...input.files].map((file) => file.name);
		}
	};
</script>

{#if sendError}
	<Alert.Root variant="destructive">
		<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
		<Alert.Title>Message not sent</Alert.Title>
		<Alert.Description>{sendError}</Alert.Description>
	</Alert.Root>
{/if}

<form
	method="POST"
	action="?/send"
	enctype="multipart/form-data"
	novalidate
	class="flex flex-col gap-4"
	use:enhance={() => {
		busy = true;
		return ({ result, update }) => {
			busy = false;
			const sent =
				result.type === "success"
					? Option.getOrNull(
							Schema.decodeUnknownOption(sendSuccessSchema)(result.data)
						)?.sent
					: undefined;

			if (sent !== undefined) {
				body = "";
				nonce = newSendNonce();
				fileNames = [];
				fileResetKey += 1;
			}

			return update();
		};
	}}
>
	<Field.FieldGroup class="gap-4">
		<Field.Field data-invalid={bodyError !== undefined}>
			<Field.FieldLabel for={`${id}-body`}>Message</Field.FieldLabel>
			<Textarea
				id={`${id}-body`}
				name="body"
				bind:value={body}
				rows={4}
				maxlength={4000}
				class="min-h-28 text-sm leading-6"
				placeholder="Write a clear question or reply for the authorized participants."
				aria-invalid={bodyError !== undefined}
				aria-describedby={`${id}-body-help`}
			/>
			<Field.FieldDescription id={`${id}-body-help`}>
				Plain text up to 4,000 characters. New lines are kept. Sent messages
				cannot be edited or deleted.
			</Field.FieldDescription>
			{#if bodyError}
				<Field.FieldError>{bodyError}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={attachmentsError !== undefined}>
			<Field.FieldLabel for={`${id}-files`}>
				Attachments (optional)
			</Field.FieldLabel>
			{#key fileResetKey}
				<Input
					id={`${id}-files`}
					type="file"
					name="attachments"
					multiple
					accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
					onchange={handleFiles}
					aria-invalid={attachmentsError !== undefined}
					aria-describedby={`${id}-files-help`}
				/>
			{/key}
			<Field.FieldDescription id={`${id}-files-help`}>
				Up to 3 PDF, JPG or PNG files, 10 MB each. Attachments are for
				discussion only and never replace a formal submission.
			</Field.FieldDescription>
			{#if fileNames.length > 0}
				<p class="text-xs text-muted-foreground">
					Selected: {fileNames.join(", ")}
				</p>
			{/if}
			{#if attachmentsError}
				<Field.FieldError>{attachmentsError}</Field.FieldError>
			{/if}
		</Field.Field>
	</Field.FieldGroup>

	<input type="hidden" name="nonce" value={nonce} />

	<div class="flex flex-wrap items-center justify-between gap-3">
		<p class="text-xs text-muted-foreground tabular-nums">
			{body.length.toLocaleString("en-PH")} / 4,000 characters
		</p>
		<Button
			type="submit"
			class="min-h-11"
			disabled={busy}
			aria-busy={busy}
		>
			{#if busy}
				<Spinner data-icon="inline-start" aria-label="Sending message" />
				Sending…
			{:else}
				<HugeiconsIcon
					icon={SendIcon}
					data-icon="inline-start"
					aria-hidden="true"
				/>
				Send message
			{/if}
		</Button>
	</div>
</form>

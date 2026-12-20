<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { announcementAuthorRoleLabel } from "#lib/features/student/announcements/display.ts";
	import { newSendNonce } from "#lib/features/student/communication/helpers.ts";
	import { settle } from "#lib/settle.ts";

	import { textOption } from "./helpers.ts";
	import type { AnnouncementInquiryContextData, RequestActionData } from "./types.ts";

	interface Props {
		context: AnnouncementInquiryContextData;
		form: RequestActionData | undefined;
	}

	let { context, form }: Props = $props();

	const active = $derived(
		form?.intent === "announcement_inquiry" ? form : undefined
	);

	const error = $derived(active?.error);
	const bodyError = $derived(active?.fieldErrors?.["body"]);

	let body = $state(untrack(() => textOption(form?.values?.["body"], "")));
	let nonce = $state(untrack(() => context.sendNonce));
	let busy = $state(false);
	let lastSlug = $state(untrack(() => context.subjectSlug));

	const id = $props.id();
	const existingThreadOpen = $derived(context.existingThreadStatus === "open");

	const existingThreadState = $derived(
		context.existingThreadStatus === "archived" ? "archived" : "closed"
	);

	const actionHref = $derived(
		`?announcement=${encodeURIComponent(context.subjectSlug)}&/askAnnouncement`
	);

	$effect(() => {
		if (context.subjectSlug !== lastSlug) {
			lastSlug = context.subjectSlug;
			body = "";
			nonce = context.sendNonce;
			busy = false;
		}
	});
</script>

<div class="flex flex-col gap-5">
	{#if context.existingThreadSlug}
		<Alert.Root
			class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink"
		>
			<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
			<Alert.Title>
				{existingThreadOpen ? "Existing conversation" : "Read-only conversation"}
			</Alert.Title>
			<Alert.Description class="text-foreground/80">
				{#if existingThreadOpen}
					<p>
						You already have a conversation about this announcement. Sending this
						form adds your message to that open thread.
					</p>
				{:else}
					<p>
						You already have a conversation about this announcement, but it is
						{existingThreadState} and read-only. Sending this form will not add your
						message. Ask your adviser or the school office to reopen it or start
						a new request.
					</p>
				{/if}
				<div class="mt-2">
					<Button
						href={`/student/inbox/${encodeURIComponent(context.existingThreadSlug)}`}
						variant="outline"
						size="sm"
					>
						Open existing conversation
					</Button>
				</div>
			</Alert.Description>
		</Alert.Root>
	{/if}

	<Card.Root class="min-w-0">
		<Card.Header>
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<p
						class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
					>
						Announcement
					</p>
					<Card.Title
						class="mt-1 text-lg leading-7 font-semibold break-words text-foreground"
					>
						{context.title}
					</Card.Title>
					<Card.Description class="break-words">
						{context.authorName} · {announcementAuthorRoleLabel(context.authorRole)}
					</Card.Description>
				</div>
				<Button href={context.recordHref} variant="outline" class="min-h-11">
					Open announcement
				</Button>
			</div>
		</Card.Header>
		<Card.Content class="min-w-0">
			<form
				novalidate
				method="POST"
				action={actionHref}
				class="flex flex-col gap-5"
				use:enhance={() => {
					busy = true;
					return async ({ result, update }) => {
						if (
							result.type === "success" ||
							result.type === "failure" ||
							result.type === "redirect"
						) {
							nonce = newSendNonce();
						}
						const outcome = await settle(() => update({ reset: false }));
						busy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				{#if error}
					<Alert.Root variant="destructive">
						<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
						<Alert.Title>Question not sent</Alert.Title>
						<Alert.Description>{error}</Alert.Description>
					</Alert.Root>
				{/if}

				<Alert.Root
					class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink"
				>
					<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
					<Alert.Title>Private conversation</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>
							Only you and {context.authorName} can read this conversation. Other
							students cannot access the thread.
						</p>
					</Alert.Description>
				</Alert.Root>

				<Field.FieldGroup class="gap-4">
					<Field.Field data-invalid={bodyError !== undefined}>
						<Field.FieldLabel for={`${id}-body`}>Your question</Field.FieldLabel>
						<Textarea
							id={`${id}-body`}
							name="body"
							bind:value={body}
							rows={6}
							maxlength={4000}
							class="min-h-32 text-sm leading-6"
							placeholder="Write your question about this announcement."
							aria-invalid={bodyError !== undefined}
							aria-describedby={`${id}-body-help`}
						/>
						<Field.FieldDescription id={`${id}-body-help`}>
							Required. Plain text up to 4,000 characters. New lines are kept.
							Sent messages cannot be edited or deleted.
						</Field.FieldDescription>
						{#if bodyError}
							<Field.FieldError>{bodyError}</Field.FieldError>
						{/if}
					</Field.Field>
				</Field.FieldGroup>

				<input type="hidden" name="announcementSlug" value={context.subjectSlug} />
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
							<Spinner data-icon="inline-start" aria-label="Sending question" />
							Sending question…
						{:else}
							<HugeiconsIcon
								icon={SendIcon}
								data-icon="inline-start"
								aria-hidden="true"
							/>
							Send question
						{/if}
					</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>
</div>

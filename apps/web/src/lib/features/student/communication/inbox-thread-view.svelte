<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import AttachmentIcon from "@hugeicons/core-free-icons/AttachmentIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";
	import { cn } from "#lib/utils.js";

	import InboxComposer from "./inbox-composer.svelte";
	import {
		formatFileSize,
		inboxHref,
		roleLabel,
		statusLabel,
		statusTone,
	} from "./helpers.ts";
	import type { InboxFilterState } from "./helpers.ts";
	import type {
		InboxThreadActionData,
		InboxThreadData,
	} from "./types.ts";

	interface Props {
		actionData: InboxThreadActionData | undefined;
		basePath?: string;
		filters: InboxFilterState;
		sendNonce: string;
		thread: InboxThreadData;
	}

	let {
		actionData,
		basePath = "/student/inbox",
		filters,
		sendNonce,
		thread,
	}: Props = $props();

	const participantsLine = $derived(
		thread.participants
			.map(
				(participant) =>
					`${participant.name} (${roleLabel(participant.participantRole ?? participant.role)})`
			)
			.join(", ")
	);

	const sent = $derived(actionData?.sent);
</script>

<div class="flex min-w-0 flex-col gap-4">
	<Button
		href={inboxHref(filters, basePath)}
		variant="ghost"
		class="min-h-11 self-start lg:hidden"
	>
		<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
		Back to Inbox
	</Button>

	{#if sent !== undefined}
		<Alert.Root
			class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
		>
			<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
			<Alert.Title>{sent.title}</Alert.Title>
			<Alert.Description class="text-foreground/80">{sent.text}</Alert.Description>
		</Alert.Root>
	{/if}

	<section class="min-w-0 rounded-xl border border-border bg-card text-card-foreground">
		<header class="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
			<div class="min-w-0">
				<div class="flex flex-wrap items-center gap-2">
					<h2 class="text-lg leading-7 font-semibold text-foreground">{thread.title}</h2>
					<StatusBadge label={statusLabel(thread.status)} tone={statusTone(thread.status)} />
				</div>
				<p class="mt-0.5 text-sm text-muted-foreground">{thread.contextLabel}</p>
				<p class="mt-1 text-xs text-muted-foreground">{participantsLine}</p>
			</div>
			{#if thread.recordHref}
				<Button href={thread.recordHref} variant="outline" class="min-h-11">
					Open related record
				</Button>
			{/if}
		</header>

		<div class="flex flex-col gap-4 px-4 py-4 sm:px-5">
			{#if thread.closedReason}
				<div
					class="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-sm text-muted-foreground"
				>
					<HugeiconsIcon icon={LockIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					<span><span class="font-medium text-foreground">Read-only conversation.</span> {thread.closedReason}</span>
				</div>
			{/if}

			{#if thread.messages.length === 0}
				<div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center">
					<HugeiconsIcon icon={Message01Icon} class="size-5 text-muted-foreground" aria-hidden="true" />
					<p class="text-sm font-medium text-foreground">No messages yet</p>
					<p class="max-w-sm text-xs text-muted-foreground">
						Write the first message below. Only authorized participants can read this conversation.
					</p>
				</div>
			{:else}
				<ol class="flex flex-col gap-3">
					{#each thread.messages as message (message.id)}
						<li
							class={cn(
								"rounded-xl border px-3.5 py-3",
								message.isOwn
									? "border-state-info-ink/40 bg-state-info-soft/60"
									: "border-border bg-muted/30"
							)}
						>
							<div class="flex flex-wrap items-center justify-between gap-2">
								<p class="text-sm font-medium text-foreground">
									{message.isOwn ? "You" : message.senderName}
									<span class="font-normal text-muted-foreground">
										· {roleLabel(message.senderRole)}
									</span>
								</p>
								<span class="text-xs text-muted-foreground">
									{formatStudentDateTime(message.createdAt)}
								</span>
							</div>
							<p class="mt-2 text-sm leading-6 break-words whitespace-pre-wrap text-foreground">
								{message.body}
							</p>
							{#if message.attachments.length > 0}
								<ul class="mt-3 flex flex-col gap-1.5" aria-label="Message attachments">
									{#each message.attachments as attachment (attachment.id)}
										<li>
											<a
												href={resolve(toAppPath(attachment.href))}
												class="inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground no-underline outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
												aria-label={`Download ${attachment.fileName}`}
											>
												<HugeiconsIcon
													icon={AttachmentIcon}
													class="size-4 shrink-0 text-muted-foreground"
													aria-hidden="true"
												/>
												<span class="truncate">{attachment.fileName}</span>
												<span class="shrink-0 text-xs text-muted-foreground">
													{formatFileSize(attachment.sizeBytes)}
												</span>
											</a>
										</li>
									{/each}
								</ul>
							{/if}
						</li>
					{/each}
				</ol>
			{/if}

			{#if thread.canReply}
				<div class="border-t border-border pt-4">
					<InboxComposer
						threadSlug={thread.slug}
						{sendNonce}
						actionData={actionData ?? undefined}
					/>
				</div>
			{:else if actionData?.intent === "send" && actionData.error}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Message not sent</Alert.Title>
					<Alert.Description>{actionData.error}</Alert.Description>
				</Alert.Root>
			{/if}
		</div>
	</section>
</div>
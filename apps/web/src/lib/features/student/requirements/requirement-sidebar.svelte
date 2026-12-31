<script lang="ts">
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import {
		formatStudentDate,
		studentStatusLabel,
	} from "#lib/features/student/format.ts";

	import { formatBytes, requirementStatusTone } from "./display.ts";
	import type { RequirementDetailView } from "./types.ts";

	interface Props {
		detail: RequirementDetailView;
	}

	let { detail }: Props = $props();

	const waitingVersions = $derived(
		detail.templateVersions.filter((version) => !version.ready)
	);

	const waitingVersionNumbers = $derived(
		waitingVersions.map((version) => version.version).join(", ")
	);

	const waitingVersionNote = $derived.by(() => {
		if (waitingVersions.length === 0) {
			return "The assigned template is being checked.";
		}

		if (waitingVersions.length === 1) {
			return `Version ${waitingVersionNumbers} is being checked.`;
		}

		return `Versions ${waitingVersionNumbers} are being checked.`;
	});

	const pendingVersions = $derived.by(() => {
		const current = detail.template;

		if (current === null) {
			return [];
		}

		return detail.templateVersions.filter(
			(version) => !version.ready && version.version > current.version
		);
	});

	const pendingVersionNumbers = $derived(
		pendingVersions.map((version) => version.version).join(", ")
	);

	const pendingVersionNote = $derived.by(() => {
		if (pendingVersions.length === 0) {
			return "";
		}

		if (pendingVersions.length === 1) {
			return `Version ${pendingVersionNumbers} is being checked and is not available yet.`;
		}

		return `Versions ${pendingVersionNumbers} are being checked and are not available yet.`;
	});
</script>

<aside
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-label="Requirement details"
>
	<div class="flex flex-wrap items-start justify-between gap-2">
		<h2 class="text-lg font-semibold text-foreground">Requirement details</h2>
		<StatusBadge
			label={detail.statusLabel}
			tone={requirementStatusTone(detail.statusKey)}
		/>
	</div>

	<dl class="flex flex-col gap-3 text-sm">
		{#if detail.placement}
			<div class="min-w-0">
				<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
					Placement
				</dt>
				<dd class="mt-0.5 font-medium break-words text-foreground">
					{detail.placement.companyName}
				</dd>
				<dd class="text-xs text-muted-foreground">
					{studentStatusLabel(detail.placement.status)}
				</dd>
			</div>
		{/if}

		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Deadline
			</dt>
			<dd class="mt-0.5 flex flex-wrap items-center gap-2 font-medium text-foreground">
				{#if detail.deadline}
					<span class="inline-flex items-center gap-1.5">
						<HugeiconsIcon
							icon={Calendar03Icon}
							class="size-4 shrink-0 text-muted-foreground"
							aria-hidden="true"
						/>
						{formatStudentDate(detail.deadline)}
					</span>
					{#if detail.late}
						<StatusBadge label="Late" tone="danger" />
					{/if}
				{:else}
					No deadline
				{/if}
			</dd>
			{#if detail.late}
				<p class="mt-1 text-xs text-muted-foreground">
					Submitted after the deadline. Late work still reaches your adviser
					with a late marker.
				</p>
			{/if}
		</div>

		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Constraints
			</dt>
			<dd class="mt-0.5 text-foreground">
				Format: {detail.allowedFormatsLabel}
			</dd>
			<dd class="text-foreground">Maximum size: {detail.maxSizeLabel}</dd>
			{#if detail.scopeLabel}
				<dd class="mt-0.5 text-xs break-words text-muted-foreground">
					Scope: {detail.scopeLabel}
				</dd>
			{/if}
		</div>
	</dl>

	<Separator />

	<div class="flex flex-col gap-2">
		<h3 class="text-sm font-semibold text-foreground">Assigned template</h3>
		{#if detail.template}
			<div class="min-w-0">
				<p class="text-sm font-medium break-words text-foreground">
					{detail.template.fileName}
				</p>
				<p class="mt-0.5 font-mono text-xs text-muted-foreground">
					Version {detail.template.version} · {formatBytes(detail.template.sizeBytes)}
				</p>
				<p class="mt-0.5 text-xs text-muted-foreground">
					Published {formatStudentDate(detail.template.publishedAt)}
				</p>
			</div>
			{#if detail.templateLocked}
				<p class="text-sm break-words text-muted-foreground">
					{detail.templateLockedReason ??
						"The evaluation form opens after approved hours reach the target."}
				</p>
				<Button variant="outline" class="min-h-11 w-full" disabled>
					<HugeiconsIcon
						icon={LockIcon}
						class="size-4"
						aria-hidden="true"
					/>
					Template locked
				</Button>
			{:else}
				<Button
					href={detail.template.href}
					variant="outline"
					class="min-h-11 w-full"
					aria-label={`Download ${detail.template.fileName}`}
				>
					<HugeiconsIcon
						icon={Download01Icon}
						class="size-4"
						aria-hidden="true"
					/>
					Download template
				</Button>
			{/if}
			{#if pendingVersionNote}
				<p class="text-xs break-words text-muted-foreground">
					{pendingVersionNote}
				</p>
			{/if}
		{:else if detail.templateVersions.length > 0}
			<p class="text-sm break-words text-muted-foreground">
				No template version has passed the file check yet.
			</p>
			{#if detail.templateLocked}
				<p class="text-sm break-words text-muted-foreground">
					{detail.templateLockedReason ??
						"The evaluation form opens after approved hours reach the target."}
				</p>
				<Button variant="outline" class="min-h-11 w-full" disabled>
					<HugeiconsIcon
						icon={LockIcon}
						class="size-4"
						aria-hidden="true"
					/>
					Template locked
				</Button>
			{:else}
				<Button variant="outline" class="min-h-11 w-full" disabled>
					<HugeiconsIcon
						icon={LockIcon}
						class="size-4"
						aria-hidden="true"
					/>
					Template is not ready yet
				</Button>
			{/if}
			<p class="text-xs break-words text-muted-foreground">
				{waitingVersionNote} The download opens after the file check passes.
			</p>
		{:else}
			<p class="text-sm text-muted-foreground">
				No template is assigned to this requirement.
			</p>
		{/if}
	</div>

	{#if detail.approvedVersion}
		<Separator />
		<div class="flex flex-col gap-2">
			<h3 class="text-sm font-semibold text-foreground">Approved file</h3>
			<div class="min-w-0">
				<p class="text-sm font-medium break-words text-foreground">
					{detail.approvedVersion.fileName}
				</p>
				<p class="mt-0.5 font-mono text-xs text-muted-foreground">
					Version {detail.approvedVersion.versionNo} · {formatBytes(detail.approvedVersion.sizeBytes)}
				</p>
				{#if detail.feedback?.reviewerName || detail.feedback?.reviewedAt}
					<p class="mt-0.5 text-xs break-words text-muted-foreground">
						{#if detail.feedback?.reviewerName}
							Approved by {detail.feedback?.reviewerName}
						{:else}
							Approved
						{/if}
						{#if detail.feedback?.reviewedAt}
							on {formatStudentDate(detail.feedback.reviewedAt)}
						{/if}
					</p>
				{/if}
			</div>
			<Button
				href={`/student/files/${detail.approvedVersion.documentId}`}
				variant="outline"
				class="min-h-11 w-full"
				target="_blank"
				rel="noopener"
				aria-label={`Open approved file ${detail.approvedVersion.fileName}`}
			>
				<HugeiconsIcon
					icon={Download01Icon}
					class="size-4"
					aria-hidden="true"
				/>
				Open approved file
			</Button>
		</div>
	{/if}

	{#if detail.lockedReason || detail.nextAction}
		<Separator />
	{/if}

	{#if detail.lockedReason}
		<div class="flex flex-col gap-1">
			<h3 class="text-sm font-semibold text-foreground">Blocker</h3>
			<p class="text-sm break-words text-muted-foreground">
				{detail.lockedReason}
			</p>
		</div>
	{/if}

	{#if detail.nextAction}
		<Button
			href={detail.nextAction.href}
			variant="outline"
			class="min-h-11 w-full"
		>
			{detail.nextAction.label}
		</Button>
	{/if}

	<Separator />

	<div class="flex flex-col gap-2">
		<p class="text-sm text-muted-foreground">
			Need a correction, extension or exception? Send a reasoned request to
			your adviser.
		</p>
		<Button
			href="/student/requests/new"
			variant="outline"
			class="min-h-11 w-full"
		>
			<HugeiconsIcon
				icon={HelpCircleIcon}
				class="size-4"
				aria-hidden="true"
			/>
			Help and requests
		</Button>
	</div>
</aside>

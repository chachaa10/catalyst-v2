<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import {
		formatStudentMinutes,
		studentStatusLabel,
	} from "#lib/features/student/format.ts";

	interface Props {
		profile: StudentProfileView;
	}

	let { profile }: Props = $props();

	const missing = $derived(
		profile.readiness.prerequisites.filter((item) => item.state === "missing")
	);

	const met = $derived(
		profile.readiness.prerequisites.filter((item) => item.state === "complete")
	);

	const optionalDone = $derived(
		profile.readiness.optionalItems.filter((item) => item.state === "complete")
	);
</script>

<div class="flex flex-col gap-6">
	<div class="grid gap-6 lg:grid-cols-2">
		<Card.Root>
			<Card.Header>
				<div class="flex items-start gap-3">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={UserRoundIcon} class="size-4" />
					</span>
					<div class="min-w-0">
						<Card.Title class="text-base">Identity and account</Card.Title>
						<Card.Description>
							Protected records. Changes need Admin approval.
						</Card.Description>
					</div>
				</div>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				<dl class="grid gap-3 sm:grid-cols-2">
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Student ID
						</dt>
						<dd class="mt-1 font-mono text-sm tabular-nums">{profile.studentId}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Legal name
						</dt>
						<dd class="mt-1 text-sm">{profile.legalName}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Birthday
						</dt>
						<dd class="mt-1 text-sm tabular-nums">
							{profile.birthday ?? "Not set"}
						</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Gender
						</dt>
						<dd class="mt-1 text-sm">{profile.gender ?? "Not set"}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5 sm:col-span-2">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Account email
						</dt>
						<dd class="mt-1 text-sm break-all">{profile.accountEmail}</dd>
					</div>
				</dl>
				<div class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
					<p class="text-xs text-muted-foreground">
						Request a correction in Personal information for protected fields.
					</p>
					<Button href="/student/profile?section=personal" variant="outline" size="sm">
						Open Personal information
					</Button>
				</div>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<div class="flex items-start gap-3">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={Clock01Icon} class="size-4" />
					</span>
					<div class="min-w-0">
						<Card.Title class="text-base">School and placement</Card.Title>
						<Card.Description>
							Read-only facts from your enrollment and placement.
						</Card.Description>
					</div>
				</div>
			</Card.Header>
			<Card.Content>
				<dl class="grid gap-3 sm:grid-cols-2">
					<div class="rounded-lg bg-muted/40 px-3 py-2.5 sm:col-span-2">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Program
						</dt>
						<dd class="mt-1 text-sm">
							{profile.programName ?? "Not set"}
							{#if profile.programAbbreviation}
								<span class="text-muted-foreground"> ({profile.programAbbreviation})</span>
							{/if}
						</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Year level
						</dt>
						<dd class="mt-1 text-sm tabular-nums">
							{profile.yearLevel ?? "Not set"}
						</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Section
						</dt>
						<dd class="mt-1 text-sm">{profile.sectionName ?? "Not assigned"}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Enrollment status
						</dt>
						<dd class="mt-1 text-sm">
							{profile.enrollmentStatus
								? studentStatusLabel(profile.enrollmentStatus)
								: "Not set"}
						</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Term
						</dt>
						<dd class="mt-1 text-sm">{profile.termName ?? "Not set"}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Assigned adviser
						</dt>
						<dd class="mt-1 text-sm">{profile.adviserName ?? "Not assigned"}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Official hours
						</dt>
						<dd class="mt-1 font-mono text-sm tabular-nums">
							{profile.officialMinutes === null
								? "Not set"
								: formatStudentMinutes(profile.officialMinutes)}
						</dd>
					</div>
				</dl>
			</Card.Content>
		</Card.Root>
	</div>

	<Card.Root>
		<Card.Header>
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="flex items-start gap-3">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={CheckmarkCircle01Icon} class="size-4" />
					</span>
					<div class="min-w-0">
						<Card.Title class="text-base">Readiness checklist</Card.Title>
						<Card.Description>
							Missing prerequisites block applications. Optional improvements help matching
							without blocking browsing or external registration.
						</Card.Description>
					</div>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<StatusBadge
						label={profile.readiness.missingPrerequisites === 0
							? "Prerequisites met"
							: `${profile.readiness.missingPrerequisites} missing prerequisite${profile.readiness.missingPrerequisites === 1 ? "" : "s"}`}
						tone={profile.readiness.missingPrerequisites === 0
							? "success"
							: "danger"}
					/>
					<StatusBadge
						label={`${profile.readiness.optionalComplete} of ${profile.readiness.optionalTotal} optional items added`}
						tone="neutral"
					/>
				</div>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-5">
			<section class="flex flex-col gap-3" aria-labelledby="prerequisites-title">
				<h2 id="prerequisites-title" class="text-sm font-semibold">
					Prerequisites
				</h2>
				{#if missing.length > 0}
					<div
						class="flex items-start gap-2.5 rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2.5 text-sm text-state-danger-ink"
						role="alert"
					>
						<HugeiconsIcon
							icon={AlertCircleIcon}
							class="mt-0.5 size-4 shrink-0"
							aria-hidden="true"
						/>
						<p>
							{missing.length} required
							{missing.length === 1 ? "item is" : "items are"} missing. Resolve them
							before you apply.
						</p>
					</div>
				{/if}
				<ul class="flex flex-col gap-2">
					{#each profile.readiness.prerequisites as item (item.key)}
						<li
							class="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
						>
							<div class="min-w-0">
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium">{item.label}</span>
									<StatusBadge
										label={item.state === "complete" ? "On file" : "Missing"}
										tone={item.state === "complete" ? "success" : "danger"}
									/>
								</div>
								<p class="mt-1 text-sm text-muted-foreground">{item.detail}</p>
							</div>
							{#if item.state === "missing" && item.href}
								<Button href={item.href} variant="outline" size="sm">
									Resolve
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
				{#if met.length > 0}
					<p class="text-xs text-muted-foreground">
						{met.length} of {profile.readiness.prerequisites.length} prerequisites on file.
					</p>
				{/if}
			</section>

			<div class="border-t border-border pt-4">
				<section class="flex flex-col gap-3" aria-labelledby="optional-title">
					<h2 id="optional-title" class="text-sm font-semibold">
						Optional improvements
					</h2>
					<ul class="grid gap-2 sm:grid-cols-2">
						{#each profile.readiness.optionalItems as item (item.key)}
							<li
								class="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5"
							>
								<div class="flex flex-wrap items-center justify-between gap-2">
									<span class="font-medium">{item.label}</span>
									<StatusBadge
										label={item.state === "complete" ? "Added" : "Optional"}
										tone={item.state === "complete" ? "success" : "neutral"}
									/>
								</div>
								<p class="text-sm text-muted-foreground">{item.detail}</p>
								{#if item.state !== "complete" && item.href}
									<Button
										href={item.href}
										variant="outline"
										size="sm"
										class="w-fit"
									>
										Open
									</Button>
								{/if}
							</li>
						{/each}
					</ul>
					<p class="text-xs text-muted-foreground">
						{optionalDone.length} of {profile.readiness.optionalTotal} optional
						improvements added.
					</p>
				</section>
			</div>
		</Card.Content>
	</Card.Root>
</div>

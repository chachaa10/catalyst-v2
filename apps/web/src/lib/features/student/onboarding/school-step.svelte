<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import { Button } from "#lib/components/ui/button/index.js";
	import { studentStatusLabel } from "#lib/features/student/format.ts";

	interface Props {
		profile: StudentProfileView;
	}

	let { profile }: Props = $props();
</script>

<section
	class="rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6"
	aria-labelledby="step-title"
>
	<div class="flex flex-col gap-4">
		<div class="flex flex-col gap-1">
			<h2 id="step-title" class="text-lg font-semibold">School details</h2>
			<p class="text-sm text-muted-foreground">
				These facts come from your school record and are read-only here.
			</p>
		</div>

		<dl class="divide-y divide-border border-y border-border">
			<div class="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:items-baseline sm:gap-4">
				<dt class="text-sm text-muted-foreground">Institution</dt>
				<dd class="text-sm font-medium text-foreground">
					{profile.institutionName ?? "Not set"}
				</dd>
			</div>
			<div class="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:items-baseline sm:gap-4">
				<dt class="text-sm text-muted-foreground">Program</dt>
				<dd class="text-sm font-medium text-foreground">
					{profile.programName ?? "Not set"}
					{#if profile.programAbbreviation}
						<span class="text-muted-foreground"> ({profile.programAbbreviation})</span>
					{/if}
				</dd>
			</div>
			<div class="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:items-baseline sm:gap-4">
				<dt class="text-sm text-muted-foreground">Year level</dt>
				<dd class="text-sm font-medium text-foreground">
					{profile.yearLevel === null ? "Not set" : `Year ${profile.yearLevel}`}
				</dd>
			</div>
			<div class="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:items-baseline sm:gap-4">
				<dt class="text-sm text-muted-foreground">Section</dt>
				<dd class="text-sm font-medium text-foreground">
					{profile.sectionName ?? "Not assigned"}
				</dd>
			</div>
			<div class="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:items-baseline sm:gap-4">
				<dt class="text-sm text-muted-foreground">Enrollment term</dt>
				<dd class="text-sm font-medium text-foreground">
					{profile.termName ?? "Not set"}
				</dd>
			</div>
			<div class="grid gap-0.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:items-baseline sm:gap-4">
				<dt class="text-sm text-muted-foreground">Enrollment status</dt>
				<dd class="text-sm font-medium text-foreground">
					{profile.enrollmentStatus
						? studentStatusLabel(profile.enrollmentStatus)
						: "Not set"}
				</dd>
			</div>
		</dl>

		<p
			class="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-sm text-muted-foreground"
		>
			<HugeiconsIcon
				icon={InformationCircleIcon}
				class="mt-0.5 size-4 shrink-0"
				aria-hidden="true"
			/>
			<span>
				Need a correction? Request one in the review step. Current values stay in effect
				until Admin approves the change.
			</span>
		</p>

		<div class="flex justify-end border-t border-border pt-4">
			<Button href="/student/onboarding?step=personal" class="min-h-11">
				Continue to personal information
				<HugeiconsIcon
					icon={ArrowRight01Icon}
					data-icon="inline-end"
					aria-hidden="true"
				/>
			</Button>
		</div>
	</div>
</section>
<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { studentStatusLabel } from "#lib/features/student/format.ts";

	interface Props {
		profile: StudentProfileView;
	}

	let { profile }: Props = $props();
</script>

<div class="flex flex-col gap-5">
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Review your school details</Card.Title>
			<Card.Description>
				These facts come from your school record and are read-only here. Check that your
				program, year level, section and term are correct.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5 sm:col-span-2">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Institution
					</dt>
					<dd class="mt-1 text-sm">{profile.institutionName ?? "Not set"}</dd>
				</div>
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
					<dd class="mt-1 text-sm tabular-nums">{profile.yearLevel ?? "Not set"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Section
					</dt>
					<dd class="mt-1 text-sm">{profile.sectionName ?? "Not assigned"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Enrollment term
					</dt>
					<dd class="mt-1 text-sm">{profile.termName ?? "Not set"}</dd>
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
			</dl>

			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Need a correction?</Alert.Title>
				<Alert.Description class="text-foreground/80">
					Request a correction during the review step. Admin decides protected school and
					identity changes. Current values stay in effect while a request is pending.
				</Alert.Description>
			</Alert.Root>

			<div class="flex justify-end border-t border-border pt-4">
				<Button href="/student/onboarding?step=personal" class="min-h-11">
					Continue to personal information
					<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
				</Button>
			</div>
		</Card.Content>
	</Card.Root>
</div>

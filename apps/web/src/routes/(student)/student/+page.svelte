<script lang="ts">
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import HomeEmpty from "#lib/features/role-home/components/home-empty.svelte";
	import HomeError from "#lib/features/role-home/components/home-error.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import {
		formatHomeDate,
		formatMinutes,
		statusLabel,
	} from "#lib/features/role-home/role-home.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Student home · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={GraduationCapIcon}>
	{#if data.summary.kind === "error"}
		<HomeError message={data.summary.message} />
	{:else if data.summary.kind === "empty"}
		<HomeEmpty
			icon={Briefcase01Icon}
			title="No placement yet"
			text="You do not have a placement at the moment. Talk to your adviser about your placement status and the next steps."
		/>
	{:else}
		{@const placement = data.summary.value}
		<Card>
			<CardHeader>
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 class="flex items-center gap-2 text-lg leading-6 font-semibold">
						<span
							class="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
							aria-hidden="true"
						>
							<HugeiconsIcon
								icon={Briefcase01Icon}
								class="size-4"
								aria-hidden="true"
							/>
						</span>
						My placement
					</h2>
					<span
						class="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
					>
						{statusLabel(placement.status)}
					</span>
				</div>
			</CardHeader>
			<CardContent>
				<p class="text-xl leading-7 font-semibold">{placement.companyName}</p>

				<dl class="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
					<div>
						<dt
							class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
						>
							Adviser
						</dt>
						<dd class="mt-1">{placement.adviserName}</dd>
					</div>
					<div>
						<dt
							class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
						>
							Company supervisor
						</dt>
						<dd class="mt-1">
							{placement.supervisorName ?? "Not set"}
						</dd>
					</div>
					<div>
						<dt
							class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
						>
							Program and section
						</dt>
						<dd class="mt-1">
							{placement.programCode} · {placement.sectionCourseCode}
						</dd>
					</div>
					<div>
						<dt
							class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
						>
							Started
						</dt>
						<dd class="mt-1">{formatHomeDate(placement.startedAt)}</dd>
					</div>
					<div>
						<dt
							class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
						>
							Hours recorded
						</dt>
						<dd class="mt-1">
							{formatMinutes(placement.hours.recordedMinutes)}
							{#if placement.hours.targetMinutes !== null}
								<span class="text-muted-foreground">
									of {formatMinutes(placement.hours.targetMinutes)} target
								</span>
							{/if}
						</dd>
					</div>
					<div>
						<dt
							class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
						>
							Narrative report
						</dt>
						<dd class="mt-1">{statusLabel(placement.narrativeStatus)}</dd>
					</div>
					{#if placement.pefBlockedReason !== null}
						<div>
							<dt
								class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
							>
								PEF form
							</dt>
							<dd class="mt-1">{placement.pefBlockedReason}</dd>
						</div>
					{/if}
				</dl>

			</CardContent>
		</Card>
	{/if}
</RoleHomeShell>

<script lang="ts">
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import LayoutTemplateIcon from "@hugeicons/core-free-icons/LayoutTemplateIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import InitialFolderPanel from "#lib/features/student/requirements/initial-folder-panel.svelte";
	import RequirementRow from "#lib/features/student/requirements/requirement-row.svelte";
	import {
		folderSuccessMessage,
		requirementStageHelp,
	} from "#lib/features/student/requirements/display.ts";
	import type { RequirementListActionData } from "#lib/features/student/requirements/types.ts";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import {
		formatStudentMinutes,
		studentStatusLabel,
	} from "#lib/features/student/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(
		loaded.result.kind === "ready" ? loaded.result.value : null
	);

	const actionForm: RequirementListActionData = $derived(form ?? null);

	const folderError = $derived(
		actionForm !== null &&
			"error" in actionForm &&
			actionForm.action === "folder"
			? actionForm.error
			: null
	);

	const folderSuccess = $derived(
		actionForm !== null && "folder" in actionForm
			? folderSuccessMessage(actionForm.folder)
			: null
	);

	const folderSlugs = $derived(
		new Set(
			(view?.initialFolder.items ?? []).flatMap((item) =>
				item.requirementSlug === null ? [] : [item.requirementSlug]
			)
		)
	);

	const totalRequirements = $derived(
		(view?.groups ?? []).reduce((sum, group) => sum + group.items.length, 0)
	);
</script>

<svelte:head>
	<title>Requirements · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Requirements"
		description="Required documents grouped by stage. Your adviser reviews each file and records feedback."
	>
		<Button href="/student/templates" variant="outline" class="min-h-11">
			<HugeiconsIcon
				icon={LayoutTemplateIcon}
				class="size-4"
				aria-hidden="true"
			/>
			Forms and templates
		</Button>
		<Button href="/student/war" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={File02Icon} class="size-4" aria-hidden="true" />
			Weekly reports
		</Button>
		<Button href="/student/time-records" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={Clock01Icon} class="size-4" aria-hidden="true" />
			Time records
		</Button>
	</PageHeader>

	{#if loaded.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load requirements"
			description={loaded.result.message}
			href={loaded.retryHref}
			actionLabel="Try again"
		/>
	{:else if view}
		{#if view.placement === null}
			<FeedbackState
				kind="empty"
				title="Requirements open after placement confirmation"
				description="Your requirements appear after your placement is confirmed. Check your placement progress or explore internships while you wait."
			/>
			<div class="flex flex-wrap gap-2">
				<Button href="/student/placement" class="min-h-11">My placement</Button>
				<Button href="/student/postings" variant="outline" class="min-h-11">
					Explore internships
				</Button>
			</div>
		{:else}
			<section
				class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
				aria-labelledby="requirements-placement-heading"
			>
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="min-w-0">
						<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Current placement
						</p>
						<h2
							id="requirements-placement-heading"
							class="mt-1 text-lg font-semibold break-words text-foreground"
						>
							{view.placement.companyName}
						</h2>
						<div class="mt-1.5">
							<StatusBadge
								label={studentStatusLabel(view.placement.status)}
								tone={view.placement.status === "active"
									? "active"
									: "neutral"}
							/>
						</div>
					</div>

					<div class="min-w-0 sm:min-w-64">
						<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Final requirements gate
						</p>
						<div class="mt-1 flex flex-wrap items-center gap-2">
							<p class="font-mono text-sm font-medium text-foreground">
								{formatStudentMinutes(view.hours.officialMinutes)}
								{#if view.hours.targetMinutes !== null}
									of {formatStudentMinutes(view.hours.targetMinutes)}
								{:else}
									of Not set
								{/if}
							</p>
							<StatusBadge
								label={view.hours.gateOpen
									? "Final requirements open"
									: "Final requirements locked"}
								tone={view.hours.gateOpen ? "success" : "warning"}
							/>
						</div>
						{#if view.hours.blockedReason}
							<p class="mt-1 max-w-xl text-xs break-words text-muted-foreground">
								{view.hours.blockedReason}
							</p>
						{:else if view.placement}
							<p class="mt-1 text-xs text-muted-foreground">
								Official approved hours meet the target. Final requirements are
								open.
							</p>
						{/if}
					</div>
				</div>
			</section>

			{#if totalRequirements === 0}
				<FeedbackState
					kind="empty"
					title="No requirements yet"
					description="No active requirements apply to your enrollment right now."
				/>
			{:else}
				<div class="flex flex-col gap-6">
					{#each view.groups as group (group.stage)}
						{@const rows = group.stage === "pre_deployment"
							? group.items.filter((item) => !folderSlugs.has(item.slug))
							: group.items}
						<section
							class="rounded-xl border border-border bg-card"
							aria-labelledby={`requirement-stage-${group.stage}`}
						>
							<div class="flex flex-wrap items-start justify-between gap-2 px-4 py-4 sm:px-5">
								<div class="min-w-0">
									<h2
										id={`requirement-stage-${group.stage}`}
										class="text-lg font-semibold text-foreground"
									>
										{group.label}
									</h2>
									<p class="mt-0.5 max-w-2xl text-sm text-muted-foreground">
										{requirementStageHelp[group.stage]}
									</p>
								</div>
								<span class="shrink-0 font-mono text-xs text-muted-foreground">
									{group.items.length} {group.items.length === 1
										? "requirement"
										: "requirements"}
								</span>
							</div>

							{#if group.stage === "pre_deployment" && view.initialFolder}
								<Separator />
								<InitialFolderPanel
									folder={view.initialFolder}
									error={folderError}
									success={folderSuccess}
								/>
							{/if}

							{#if rows.length > 0}
								<Separator />
								<ul class="divide-y divide-border">
									{#each rows as item (item.slug)}
										<li>
											<RequirementRow {item} />
										</li>
									{/each}
								</ul>
							{:else if group.stage !== "pre_deployment"}
								<Separator />
								<p class="px-4 py-4 text-sm text-muted-foreground sm:px-5">
									No requirements in this stage.
								</p>
							{/if}
						</section>
					{/each}
				</div>
			{/if}
		{/if}
	{/if}
</div>

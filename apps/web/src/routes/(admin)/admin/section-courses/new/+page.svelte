<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import * as Select from "#lib/components/ui/select/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import { settle } from "#lib/settle.ts";
	import {
		initialProgramAdviserCreateValues,
		sectionCourseCreateSubmitLabel,
	} from "#lib/features/admin/section-courses-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const initialValues = untrack(() => initialProgramAdviserCreateValues(loaded));

	let selectedProgramCode = $state(initialValues.programCode);
	let selectedTermCode = $state(initialValues.termCode);
	let selectedAdviserId = $state(initialValues.adviserId);
	let busy = $state(false);
</script>

<svelte:head>
	<title>New section course · Catalyst</title>
</svelte:head>

<div class="flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="New section course" description="Assign one adviser to all sections of a program and term.">
		<Button href="/admin/section-courses" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			All section courses
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<section class="max-w-2xl rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="new-section-course-title">
		<h2 id="new-section-course-title" class="text-base font-semibold">Program adviser details</h2>

		<form
			novalidate
			method="POST"
			use:enhance={() => {
				busy = true;

				return async ({ update }) => {
					const outcome = await settle(() => update());
					busy = false;

					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
			class="mt-5 flex flex-col gap-4"
		>
			<FormField id="programCode" label="Program">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="programCode" bind:value={selectedProgramCode} items={loaded.programs}>
						<Select.Trigger
							{id}
							aria-label="Program"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each loaded.programs as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField id="termCode" label="Term">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="termCode" bind:value={selectedTermCode} items={loaded.terms}>
						<Select.Trigger
							{id}
							aria-label="Term"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each loaded.terms as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField id="adviserId" label="Adviser">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="adviserId" bind:value={selectedAdviserId} items={loaded.advisers}>
						<Select.Trigger
							{id}
							aria-label="Adviser"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each loaded.advisers as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<div class="border-t border-border pt-4">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
					{sectionCourseCreateSubmitLabel(busy)}
				</Button>
			</div>
		</form>
	</section>
</div>

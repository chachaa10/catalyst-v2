<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedGroup = $state(data.group);

	const allowedFor = (role: string, action: string) =>
		data.matrix.ok
			? (data.matrix.value.find((row) => row.role === role && row.action === action)?.allowed ?? false)
			: false;
</script>

<svelte:head>
	<title>Permission matrix · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Permission matrix"
		description="Choose a resource group, then tick the actions each role may perform. Saving a group applies that group only."
	/>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<form method="GET" class="flex flex-wrap items-end gap-3">
		<Field>
			<FieldLabel for="group">Resource group</FieldLabel>
			<Select.Root type="single" name="group" bind:value={selectedGroup}>
				<Select.Trigger id="group" aria-label="Resource group">
					<Select.Value placeholder="Choose a resource group" />
				</Select.Trigger>
				<Select.Content>
					{#each data.groups as group (group.value)}
						<Select.Item value={group.value}>{group.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>
		<Button type="submit" variant="outline">Show group</Button>
	</form>

	{#if data.matrix.ok}
		<form method="POST" use:enhance class="flex flex-col gap-4">
			<input type="hidden" name="group" value={data.group} />

			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Action</TableHead>
							{#each data.roles as role (role)}
								<TableHead>{formatStatus(role)}</TableHead>
							{/each}
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.actions as action (action)}
							<TableRow>
								<TableCell class="font-medium">{formatStatus(action)}</TableCell>
								{#each data.roles as role (role)}
									<TableCell>
										<Checkbox
											name="cell"
											value={`${role}:${data.group}:${action}`}
											checked={allowedFor(role, action)}
											aria-label={`${formatStatus(role)} may ${formatStatus(action)} ${formatStatus(data.group)}`}
										/>
									</TableCell>
								{/each}
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>

			<div>
				<Button
					type="submit"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				>
					Save {formatStatus(data.group)} permissions
				</Button>
			</div>
		</form>
	{:else}
		<FeedbackState
			kind="error"
			title="Permissions did not load"
			description={data.matrix.message}
			href={`/admin/permissions?group=${data.group}`}
			actionLabel="Retry"
		/>
	{/if}
</div>

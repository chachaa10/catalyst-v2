<script lang="ts">
	import { enhance } from "$app/forms";
	import { CheckIcon } from "@lucide/svelte";
	import { Button } from "@ui-sdk/svelte/button";
	import { Checkbox, CheckboxIndicator } from "@ui-sdk/svelte/checkbox";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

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
		<Field name="group">
			<FieldLabel>Resource group</FieldLabel>
			<Select name="group" items={data.groups} defaultValue={data.group}>
				<SelectTrigger aria-label="Resource group">
					<SelectValue placeholder="Choose a resource group" />
				</SelectTrigger>
				<SelectContent>
					{#each data.groups as group (group.value)}
						<SelectItem value={group.value}>{group.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>
		<Button type="submit">Show group</Button>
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
											defaultChecked={allowedFor(role, action)}
											aria-label={`${formatStatus(role)} may ${formatStatus(action)} ${formatStatus(data.group)}`}
										>
											<CheckboxIndicator><CheckIcon aria-hidden="true" /></CheckboxIndicator>
										</Checkbox>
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

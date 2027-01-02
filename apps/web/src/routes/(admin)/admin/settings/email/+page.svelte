<script lang="ts">
	import { enhance } from "$app/forms";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { accountPathsFor } from "#lib/navigation/work-nav.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form:
			| {
					error?: string | undefined;
					fieldErrors?: Record<string, string> | undefined;
					limit?: number | undefined;
					message?: string | undefined;
			  }
			| null;
	}

	let { data, form }: Props = $props();
	const loaded = $derived(await data.deferred);
	const paths = accountPathsFor("admin");
	let busy = $state(false);
</script>

<svelte:head>
	<title>Email configuration · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-5">
	<nav aria-label="Account settings" class="flex flex-wrap gap-2">
		<Button href={paths.profile} variant="outline">Profile</Button>
		<Button href={paths.security} variant="outline">Account security</Button>
		<Button href="/admin/settings/email" variant="default">Email configuration</Button>
	</nav>

	{#if form?.message}
		<div class="rounded-xl border border-state-success-ink/30 bg-state-success-soft px-4 py-3 text-sm text-state-success-ink" role="status">
			{form.message}
		</div>
	{/if}

	{#if form?.error}
		<div class="rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink" role="alert">
			{form.error}
		</div>
	{/if}

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Email configuration</Card.Title>
			<Card.Description>
				Set the daily bulk email limit. The sender may still apply a lower limit.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<form
				novalidate
				method="POST"
				class="flex flex-col gap-4"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						busy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<FormField
					error={form?.fieldErrors?.["dailyLimit"]}
					id="daily-limit"
					label="Daily bulk limit"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="dailyLimit"
							type="number"
							min="1"
							max="100000"
							step="1"
							value={String(form?.limit ?? loaded.limit)}
							required
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>

				<div class="border-t border-border pt-4">
					<Button type="submit" disabled={busy} aria-busy={busy}>
						{#if busy}
							<Spinner data-icon="inline-start" />
							Saving email limit…
						{:else}
							Save email limit
						{/if}
					</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>
</div>

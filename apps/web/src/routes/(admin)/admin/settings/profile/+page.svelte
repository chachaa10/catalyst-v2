<script lang="ts">
	import { enhance } from "$app/forms";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { accountPathsFor, roleLabels } from "#lib/navigation/work-nav.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form:
			| {
					error?: string | undefined;
					fieldErrors?: Record<string, string> | undefined;
					message?: string | undefined;
					phoneNumber?: string | undefined;
			  }
			| null;
	}

	let { data, form }: Props = $props();
	const loaded = $derived(await data.deferred);
	const paths = accountPathsFor("admin");
	let busy = $state(false);
</script>

<svelte:head>
	<title>Profile · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-5">
	<nav aria-label="Account settings" class="flex flex-wrap gap-2">
		<Button href={paths.profile} variant="default">Profile</Button>
		<Button href={paths.security} variant="outline">Account security</Button>
		<Button href="/admin/settings/email" variant="outline">Email configuration</Button>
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

	<section aria-label="Protected profile">
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-base">Profile</Card.Title>
				<Card.Description>
					Your name, employee ID and account email are protected. Use the school-authorized recovery or correction process to change them.
				</Card.Description>
			</Card.Header>
			<Card.Content>
				<dl class="grid gap-3 sm:grid-cols-2">
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Name
						</dt>
						<dd class="mt-1 text-sm break-words">{data.account.name}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Account email
						</dt>
						<dd class="mt-1 text-sm break-all">{data.account.email}</dd>
					</div>
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Role
						</dt>
						<dd class="mt-1 text-sm">{roleLabels[data.account.role]}</dd>
					</div>
				</dl>
			</Card.Content>
		</Card.Root>
	</section>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Contact number</Card.Title>
			<Card.Description>
				Update the contact number shown for your Admin account. Role and access stay system-controlled.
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
					error={form?.fieldErrors?.["phoneNumber"]}
					id="admin-contact-number"
					label="Contact number"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="phoneNumber"
							type="tel"
							maxlength={30}
							value={form?.phoneNumber ?? loaded.contactNumber}
							placeholder="09XX XXX XXXX"
							autocomplete="tel"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>

				<div class="border-t border-border pt-4">
					<Button type="submit" disabled={busy} aria-busy={busy}>
						{#if busy}
							<Spinner data-icon="inline-start" />
							Saving contact number…
						{:else}
							Save contact number
						{/if}
					</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>
</div>

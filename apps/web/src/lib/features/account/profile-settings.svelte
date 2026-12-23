<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import type { RoleKey } from "#lib/navigation/work-nav.ts";
	import { roleLabels } from "#lib/navigation/work-nav.ts";
	import { settle } from "#lib/settle.ts";

	interface ProfileAccount {
		email: string;
		name: string;
		role: RoleKey;
	}

	interface ProfileChange {
		after: string | null | undefined;
		before: string | null | undefined;
		label: string;
	}

	interface Props {
		account: ProfileAccount;
		form?:
			| {
					error?: string | undefined;
					fieldErrors?: Record<string, string> | undefined;
					saved?:
						| {
								changes?: readonly ProfileChange[] | undefined;
								text: string;
								title: string;
						  }
						| undefined;
			  }
			| undefined;
		profileHref: string;
		securityHref: string;
	}

	let { account, form, profileHref, securityHref }: Props = $props();
	let busy = $state(false);
</script>

<div class="flex flex-col gap-5">
	<nav aria-label="Account settings" class="flex flex-wrap gap-2">
		<Button href={profileHref} variant="default">Profile</Button>
		<Button href={securityHref} variant="outline">Account security</Button>
	</nav>

	{#if form?.saved}
		<div
			class="rounded-xl border border-state-success-ink/30 bg-state-success-soft px-4 py-3 text-sm text-state-success-ink"
			role="status"
		>
			<p class="font-semibold">{form.saved.title}</p>
			<p>{form.saved.text}</p>
			{#each form.saved.changes ?? [] as change, index (change.label + index)}
				<p class="mt-1 text-sm">
					{change.label}: {change.before ?? "Not set"} → {change.after ?? "Not set"}
				</p>
			{/each}
		</div>
	{/if}

	{#if form?.error}
		<div
			class="rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</div>
	{/if}

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Profile</Card.Title>
			<Card.Description>
				Update the display name shown in Catalyst. The account email stays read-only.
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
				<Field.Field data-invalid={form?.fieldErrors?.["name"] !== undefined}>
					<Field.FieldLabel for="account-display-name">Display name</Field.FieldLabel>
					<Input
						id="account-display-name"
						name="name"
						value={account.name}
						required
						autocomplete="name"
						aria-invalid={form?.fieldErrors?.["name"] !== undefined}
					/>
					{#if form?.fieldErrors?.["name"]}
						<Field.FieldError>{form.fieldErrors["name"]}</Field.FieldError>
					{/if}
				</Field.Field>

				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Account email
					</p>
					<p class="mt-1 text-sm break-all">{account.email}</p>
				</div>

				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Role
					</p>
					<p class="mt-1 text-sm">{roleLabels[account.role]}</p>
				</div>

				<div class="border-t border-border pt-4">
					<Button type="submit" disabled={busy} aria-busy={busy}>
						{#if busy}
							<Spinner data-icon="inline-start" />
							Saving name…
						{:else}
							Save name
						{/if}
					</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>
</div>

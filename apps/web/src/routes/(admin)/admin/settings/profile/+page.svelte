<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { accountPathsFor, roleLabels } from "#lib/navigation/work-nav.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	const paths = accountPathsFor("admin");
</script>

<svelte:head>
	<title>Profile · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-5">
	<nav aria-label="Account settings" class="flex flex-wrap gap-2">
		<Button href={paths.profile} variant="default">Profile</Button>
		<Button href={paths.security} variant="outline">Account security</Button>
	</nav>

	{#if form?.error}
		<div
			class="rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink"
			role="alert"
		>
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
</div>

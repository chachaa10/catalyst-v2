<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import Logout01Icon from "@hugeicons/core-free-icons/Logout01Icon";
	import Moon01Icon from "@hugeicons/core-free-icons/Moon01Icon";
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";
	import { ModeWatcher, mode, toggleMode } from "mode-watcher";
	import type { Snippet } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import { Toaster } from "#lib/components/ui/sonner/index.js";
	import { accountPathsFor, roleLabels } from "#lib/navigation/work-nav.ts";
	import { settle } from "#lib/settle.ts";

	import type { RoleHomeAccount } from "#lib/features/role-home/role-home.ts";

	interface Props {
		account: RoleHomeAccount;
		children: Snippet;
		icon: IconSvgElement;
	}

	let { account, children, icon }: Props = $props();

	let signingOut = $state(false);
	const paths = $derived(accountPathsFor(account.role));
</script>

<ModeWatcher />
<Toaster position="bottom-right" richColors closeButton />

<div class="min-h-svh bg-background text-foreground">
	<header class="border-b border-border">
		<div
			class="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8"
		>
			<div class="flex min-w-0 items-center gap-3">
				<img
					src="/catalyst-logo.png"
					alt=""
					class="size-10 shrink-0 object-contain"
				/>
				<div class="min-w-0">
					<p class="truncate text-sm font-semibold">Catalyst</p>
					<p class="truncate text-xs text-muted-foreground">
						La Concepcion College
					</p>
				</div>
			</div>

			<div class="flex shrink-0 items-center gap-2">
				<Button
					type="button"
					variant="outline"
					size="icon"
					onclick={toggleMode}
					aria-label={mode.current === "dark"
						? "Switch to light theme"
						: "Switch to dark theme"}
				>
					{#if mode.current === "dark"}
						<HugeiconsIcon icon={Sun01Icon} class="size-5" aria-hidden="true" />
					{:else}
						<HugeiconsIcon icon={Moon01Icon} class="size-5" aria-hidden="true" />
					{/if}
				</Button>

				<form
					method="POST"
					action="/logout"
					use:enhance={() => {
						signingOut = true;

						return async ({ update }) => {
							const outcome = await settle(() => update());
							signingOut = false;

							if (!outcome.ok) {
								throw outcome.error;
							}
						};
					}}
				>
					<Button
						type="submit"
						variant="outline"
						disabled={signingOut}
						aria-busy={signingOut}
					>
						<HugeiconsIcon
							icon={Logout01Icon}
							data-icon="inline-start"
							aria-hidden="true"
						/>
						{signingOut ? "Signing out" : "Sign out"}
					</Button>
				</form>
			</div>
		</div>
	</header>

	<main class="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
		<p
			class="flex items-center gap-2 text-sm font-semibold tracking-wide text-state-info-ink uppercase"
		>
			<HugeiconsIcon icon={icon} class="size-4 shrink-0" aria-hidden="true" />
			{roleLabels[account.role]}
		</p>
		<h1 class="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
			Welcome, {account.name}
		</h1>

		<div class="mt-8 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
			<div class="min-w-0">
				{@render children()}
			</div>

			<Card>
				<CardHeader>
					<h2 class="text-base leading-snug font-semibold">Your account</h2>
				</CardHeader>
				<CardContent>
					<dl class="flex flex-col gap-4">
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Name
							</dt>
							<dd class="mt-1 font-medium break-words">{account.name}</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Email
							</dt>
							<dd class="mt-1 break-words">{account.email}</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Role
							</dt>
							<dd class="mt-1">{roleLabels[account.role]}</dd>
						</div>
					</dl>

					<div class="mt-6 flex flex-col gap-1 border-t border-border pt-4">
						<a
							href={resolve(toAppPath(paths.profile))}
							class="rounded-md px-2 py-2 text-sm font-medium text-state-info-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							Profile
						</a>
						<a
							href={resolve(toAppPath(paths.security))}
							class="rounded-md px-2 py-2 text-sm font-medium text-state-info-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							Account security
						</a>
						<a
							href={resolve(toAppPath("/privacy"))}
							class="rounded-md px-2 py-2 text-sm font-medium text-state-info-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							Privacy statement
						</a>
						<a
							href={resolve(toAppPath("/terms-and-conditions"))}
							class="rounded-md px-2 py-2 text-sm font-medium text-state-info-ink hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						>
							Terms and conditions
						</a>
					</div>
				</CardContent>
			</Card>
		</div>
	</main>
</div>

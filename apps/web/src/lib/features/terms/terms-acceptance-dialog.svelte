<script lang="ts">
	import { invalidateAll } from "$app/navigation";
	import { resolve } from "$app/paths";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import { acknowledgeTerms } from "#lib/features/terms/acknowledge-terms.ts";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { settle } from "#lib/settle.ts";

	interface Props {
		terms: App.TermsHoldState | null;
	}

	let { terms }: Props = $props();

	let agreed = $state(false);
	let busy = $state(false);
	let feedback = $state<string | null>(null);

	const open = $derived(terms !== null);

	const submit = async () => {
		if (terms === null) {
			return;
		}

		feedback = null;

		if (!agreed) {
			feedback = "Tick the box to accept the Terms and continue.";

			return;
		}

		busy = true;

		const outcome = await settle(() =>
			acknowledgeTerms({ token: terms.hold.token })
		);

		busy = false;

		if (!outcome.ok) {
			feedback = "Could not record your Terms acknowledgement. Try again.";

			return;
		}

		const result = outcome.value;

		if (!result.ok) {
			feedback = result.message;

			if (result.code === "CONFLICT") {
				agreed = false;

				await settle(() => invalidateAll());
			}

			return;
		}

		actionToast({
			text: "Terms accepted. You can continue.",
			tone: "success",
		});

		const refreshed = await settle(() => invalidateAll());

		if (!refreshed.ok) {
			feedback = "Could not refresh your workspace. Reload the page.";

			return;
		}

		agreed = false;
	};
</script>

<AlertDialog.Root {open}>
	{#if terms}
		<AlertDialog.Content
			class="max-h-[calc(100svh-2rem)] w-full max-w-[calc(100%-2rem)] gap-0 overflow-y-auto rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:max-w-md!"
		>
			<AlertDialog.Title
				class="text-base leading-6 font-semibold tracking-tight text-foreground"
			>
				Review and accept policies
			</AlertDialog.Title>

			<AlertDialog.Description
				class="mt-1.5 text-sm leading-6 text-muted-foreground"
			>
				Read the
				<a
					href={resolve(toAppPath("/terms-and-conditions"))}
					target="_blank"
					rel="noopener noreferrer"
					class="font-medium text-foreground underline underline-offset-4 hover:text-primary"
				>
					Terms and Conditions
				</a>
				and
				<a
					href={resolve(toAppPath("/privacy"))}
					target="_blank"
					rel="noopener noreferrer"
					class="font-medium text-foreground underline underline-offset-4 hover:text-primary"
				>
					Data Privacy Notice
				</a>
				before continuing.
			</AlertDialog.Description>

			<form
				novalidate
				onsubmit={(event) => {
					event.preventDefault();
					void submit();
				}}
				class="mt-4 flex flex-col gap-3"
			>
				{#if feedback}
					<p
						class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3.5 py-3 text-sm leading-6 text-state-danger-ink"
						role="alert"
					>
						{feedback}
					</p>
				{/if}

				<Field orientation="horizontal" class="items-start gap-2.5">
					<Checkbox
						id="terms-agree"
						name="agree"
						value="on"
						class="mt-0.5"
						disabled={busy}
						bind:checked={agreed}
					/>
					<FieldLabel for="terms-agree" class="text-sm leading-5">
						I agree to the Terms and Conditions and acknowledge that I have
						read the Data Privacy Notice
					</FieldLabel>
				</Field>

				<div class="flex pt-1 sm:justify-end">
					<Button
						type="submit"
						disabled={busy || !agreed}
						aria-busy={busy}
						class="min-h-11 w-full px-4 text-sm sm:w-auto"
					>
						{busy ? "Accepting and continuing…" : "Accept and continue"}
					</Button>
				</div>
			</form>
		</AlertDialog.Content>
	{/if}
</AlertDialog.Root>

<script lang="ts">
	import BookmarkAdd01Icon from "@hugeicons/core-free-icons/BookmarkAdd01Icon";
	import BookmarkCheck02Icon from "@hugeicons/core-free-icons/BookmarkCheck02Icon";
	import { enhance } from "$app/forms";
	import { refreshAll } from "$app/navigation";
	import { page } from "$app/state";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import { settle } from "#lib/settle.ts";

	interface Props {
		action: string;
		mode?: "detail" | "remove" | "toggle";
		postingId: string;
		returnTo?: string | null;
		saved?: boolean;
	}

	let {
		action,
		mode = "toggle",
		postingId,
		returnTo = null,
		saved = false
	}: Props = $props();

	let savedState = $state(saved);
	let pending = $state(false);

	$effect(() => {
		savedState = saved;
	});

	const targetSaved = $derived(mode === "remove" ? false : !savedState);
	const label = $derived(
		pending
			? targetSaved
				? "Saving…"
				: "Removing…"
			: mode === "remove"
				? "Remove"
				: savedState
					? "Saved"
					: "Save"
	);
	const accessibleLabel = $derived(
		mode === "remove"
			? "Remove bookmark"
			: savedState
				? "Remove bookmark"
				: "Save bookmark"
	);
</script>

<form
	method="POST"
	{action}
	novalidate
	use:enhance={() => {
		pending = true;
		const desired = targetSaved;
		return async ({ result, update }) => {
			if (result.type === "failure") {
				const data = result.data as { error?: string } | undefined;
				actionToast({
					text: data?.error ?? "Could not update the bookmark. Try again.",
					tone: "error"
				});
				pending = false;
				return;
			}

			if (result.type === "redirect") {
				const destination = new URL(result.location, page.url);

				if (
					destination.pathname === page.url.pathname &&
					destination.search === page.url.search
				) {
					savedState = desired;
					const outcome = await settle(() => refreshAll());
					pending = false;

					if (!outcome.ok) {
						throw outcome.error;
					}

					return;
				}
			} else if (result.type === "success" && mode === "toggle") {
				const data = result.data as
					| { bookmark?: { saved?: boolean } }
					| undefined;

				if (typeof data?.bookmark?.saved === "boolean") {
					savedState = data.bookmark.saved;
				}
			}

			const outcome = await settle(() => update({ reset: false }));
			pending = false;

			if (!outcome.ok) {
				throw outcome.error;
			}
		};
	}}
>
	<input type="hidden" name="postingId" value={postingId} />
	<input type="hidden" name="saved" value={String(targetSaved)} />
	{#if returnTo}
		<input type="hidden" name="returnTo" value={returnTo} />
	{/if}
	<Button
		type="submit"
		variant={savedState ? "secondary" : "outline"}
		size="sm"
		class="min-h-8"
		disabled={pending}
		aria-busy={pending}
		aria-label={accessibleLabel}
		aria-pressed={mode === "toggle" ? savedState : undefined}
	>
		<HugeiconsIcon
			icon={savedState ? BookmarkCheck02Icon : BookmarkAdd01Icon}
			data-icon="inline-start"
			aria-hidden="true"
		/>
		{label}
	</Button>
</form>

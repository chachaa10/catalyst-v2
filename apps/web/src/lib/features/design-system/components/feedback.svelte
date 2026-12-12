<script lang="ts">
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Badge from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Empty from "#lib/components/ui/empty/index.js";
	import { Progress } from "#lib/components/ui/progress/index.js";
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import type { DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head }: { demo: DemoSnippet; head: HeadSnippet } = $props();
</script>

		<section>
			{@render head("feedback", "Feedback", "Alerts, badges, progress, skeletons, spinners, empty states, and toasts.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("alert", RenderAlerts)}
				{@render demo("badge", RenderBadges)}
				{@render demo("progress / skeleton / spinner", RenderProgress)}
				{@render demo("empty", RenderEmpty)}
			</div>
		</section>

		{#snippet RenderAlerts()}
			<div class="grid gap-3">
				<Alert.Root>
					<Alert.Title>Heads up!</Alert.Title>
					<Alert.Description>You can add components to your app using the cli.</Alert.Description>
				</Alert.Root>
				<Alert.Root variant="destructive">
					<Alert.Title>Error</Alert.Title>
					<Alert.Description>Your session has expired. Please log in again.</Alert.Description>
				</Alert.Root>
			</div>
		{/snippet}

		{#snippet RenderBadges()}
			<div class="flex flex-wrap items-center gap-2">
				<Badge.Badge>Default</Badge.Badge>
				<Badge.Badge variant="secondary">Secondary</Badge.Badge>
				<Badge.Badge variant="destructive">Destructive</Badge.Badge>
				<Badge.Badge variant="outline">Outline</Badge.Badge>
				<Badge.Badge variant="ghost">Ghost</Badge.Badge>
				<Badge.Badge variant="link">Link</Badge.Badge>
			</div>
		{/snippet}

		{#snippet RenderProgress()}
			<div class="grid gap-4">
				<Progress value={66} max={100} />
				<div class="flex items-center gap-4">
					<Skeleton class="h-10 w-10 rounded-full" />
					<div class="grid flex-1 gap-2">
						<Skeleton class="h-4 w-3/4" />
						<Skeleton class="h-4 w-1/2" />
					</div>
					<Spinner />
				</div>
			</div>
		{/snippet}

		{#snippet RenderEmpty()}
			<Empty.Root class="border border-dashed">
				<Empty.Header>
					<Empty.Media variant="icon"><HugeiconsIcon icon={Sun01Icon} /></Empty.Media>
					<Empty.Title>No projects yet</Empty.Title>
					<Empty.Description>Create your first project to get started.</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<Button>Create project</Button>
				</Empty.Content>
			</Empty.Root>
		{/snippet}

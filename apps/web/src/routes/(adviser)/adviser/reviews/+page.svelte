<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
</script>

<svelte:head>
	<title>Reviews · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6">
	<h1 class="text-2xl font-semibold">Review queue</h1>
	<p class="text-sm text-muted-foreground">
		Review weekly reports, initial requirements, MOA coverage and formal holds from the
		working queues.
	</p>
	<div class="grid gap-4 sm:grid-cols-2">
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Students and folders</Card.Title>
				<Card.Description>
					Open a placement workspace to review the five initial requirements, MOA coverage
					and holds.
				</Card.Description>
			</Card.Header>
			<Card.Content>
				<Button href="/adviser/placements">Open students and folders</Button>
			</Card.Content>
		</Card.Root>
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Signed weekly reports</Card.Title>
				<Card.Description>
					Record or return submitted weekly reports, including batch review.
				</Card.Description>
			</Card.Header>
			<Card.Content>
				<Button href="/adviser/war" variant="outline">Open weekly report queue</Button>
			</Card.Content>
		</Card.Root>
	</div>
</div>

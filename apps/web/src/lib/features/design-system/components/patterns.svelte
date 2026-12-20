<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Badge from "#lib/components/ui/badge/index.js";
	import * as Breadcrumb from "#lib/components/ui/breadcrumb/index.js";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Empty from "#lib/components/ui/empty/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as InputGroup from "#lib/components/ui/input-group/index.js";
	import * as Pagination from "#lib/components/ui/pagination/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import type { DesignSystemCatalogModel, DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head, model = $bindable() }: { demo: DemoSnippet; head: HeadSnippet; model: DesignSystemCatalogModel } = $props();
</script>

		<section>
			{@render head("patterns", "Page patterns", "Compositions of the primitives above: list, detail, and form pages, plus empty, loading, error, and not-found states. Copy the structure, not the demo copy.")}

			<div class="mt-4">
				{@render demo("List page", RenderListPage)}
			</div>

			<div class="mt-4">
				{@render demo("Detail page", RenderDetailPage)}
			</div>

			<div class="mt-4 grid gap-4 lg:grid-cols-2">
				{@render demo("Form page", RenderFormPage)}
				{@render demo("Empty state", RenderEmptyState)}
			</div>

			<div class="mt-4 grid gap-4 lg:grid-cols-2">
				{@render demo("Loading state", RenderLoadingState)}
				{@render demo("Error state", RenderErrorState)}
			</div>

			<div class="mt-4">
				{@render demo("404 page", RenderNotFound)}
			</div>
		</section>

		{#snippet RenderListPage()}
			<div class="grid gap-4">
				<div class="flex flex-wrap items-end justify-between gap-3">
					<div>
						<h1 class="font-serif text-3xl font-semibold tracking-tight">Postings</h1>
						<p class="mt-1 max-w-2xl text-sm text-muted-foreground">
							Open roles from verified companies, newest first.
						</p>
					</div>
					<Button>New posting</Button>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<div class="min-w-0 flex-1">
						<InputGroup.Root>
							<InputGroup.Input placeholder="Search postings…" />
							<InputGroup.Addon align="inline-end">
								<InputGroup.Text>⌘K</InputGroup.Text>
							</InputGroup.Addon>
						</InputGroup.Root>
					</div>
					<Select.Root type="single" bind:value={model.listStatusFilter}>
						<Select.Trigger>
							<Select.Value placeholder="All statuses" />
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								<Select.Item value="published">Published</Select.Item>
								<Select.Item value="pending_review">Pending review</Select.Item>
								<Select.Item value="draft">Draft</Select.Item>
							</Select.Group>
						</Select.Content>
					</Select.Root>
					<Button variant="outline">Filter</Button>
				</div>

				<Table.Root>
					<Table.Caption>A list of your recent postings.</Table.Caption>
					<Table.Header>
						<Table.Row>
							<Table.Head>Title</Table.Head>
							<Table.Head>Status</Table.Head>
							<Table.Head class="text-right">Applicants</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						<Table.Row>
							<Table.Cell class="font-medium">Frontend intern</Table.Cell>
							<Table.Cell>
								<span class="rounded-full bg-state-success-soft px-2 py-0.5 font-mono text-xs font-medium text-state-success-ink">
									Published
								</span>
							</Table.Cell>
							<Table.Cell class="text-right">42</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Cell class="font-medium">Data analyst intern</Table.Cell>
							<Table.Cell>
								<span class="rounded-full bg-state-info-soft px-2 py-0.5 font-mono text-xs font-medium text-state-info-ink">
									Pending review
								</span>
							</Table.Cell>
							<Table.Cell class="text-right">—</Table.Cell>
						</Table.Row>
						<Table.Row>
							<Table.Cell class="font-medium">QA intern</Table.Cell>
							<Table.Cell>
								<span class="rounded-full bg-state-neutral-soft px-2 py-0.5 font-mono text-xs font-medium text-state-neutral-ink">
									Draft
								</span>
							</Table.Cell>
							<Table.Cell class="text-right">0</Table.Cell>
						</Table.Row>
					</Table.Body>
				</Table.Root>

				<Separator />

				<Pagination.Root count={48} perPage={10} bind:page={model.pageState}>
					{#snippet children({ pages, range })}
						<div class="grid justify-items-end gap-2">
							<Pagination.Content>
								<Pagination.Item><Pagination.Previous /></Pagination.Item>
								{#each pages as pageItem (pageItem.key)}
									<Pagination.Item>
										{#if pageItem.type === "page"}
											<Pagination.Link page={pageItem} isActive={pageItem.value === model.pageState}>
												{pageItem.value}
											</Pagination.Link>
										{:else}
											<Pagination.Ellipsis />
										{/if}
									</Pagination.Item>
								{/each}
								<Pagination.Item><Pagination.Next /></Pagination.Item>
							</Pagination.Content>
							<p class="font-mono text-[11px] text-muted-foreground">
								range {range.start}–{range.end} of 48 · page {model.pageState}
							</p>
						</div>
					{/snippet}
				</Pagination.Root>
			</div>
		{/snippet}

		{#snippet RenderDetailPage()}
			<div class="grid gap-4">
				<Breadcrumb.Root>
					<Breadcrumb.List>
						<Breadcrumb.Item>
							<Breadcrumb.Link href="#patterns">Postings</Breadcrumb.Link>
						</Breadcrumb.Item>
						<Breadcrumb.Separator />
						<Breadcrumb.Item>
							<Breadcrumb.Page>Frontend intern</Breadcrumb.Page>
						</Breadcrumb.Item>
					</Breadcrumb.List>
				</Breadcrumb.Root>

				<div>
					<h1 class="font-serif text-3xl font-semibold tracking-tight">Frontend intern</h1>
					<p class="mt-1 max-w-2xl text-sm text-muted-foreground">
						Build and ship Catalyst screens with the design system.
					</p>
					<div class="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground">
						<span>POST-0142</span>
						<span>BSIS · 400 hrs</span>
						<span>Updated 2026-07-01</span>
						<span class="rounded-full bg-state-success-soft px-2 py-0.5 font-medium text-state-success-ink">
							Published
						</span>
					</div>
				</div>

				<div class="grid gap-4 lg:grid-cols-2">
					<Card.Root class="w-full">
						<Card.Header>
							<Card.Title>Overview</Card.Title>
							<Card.Description>What the role involves.</Card.Description>
							<Card.Action><Badge.Badge>New</Badge.Badge></Card.Action>
						</Card.Header>
						<Card.Content>
							<p class="text-sm text-muted-foreground">Card content with a short summary.</p>
						</Card.Content>
						<Card.Footer>
							<Button size="sm">Apply</Button>
						</Card.Footer>
					</Card.Root>

					<Card.Root class="w-full">
						<Card.Header>
							<Card.Title>Requirements</Card.Title>
							<Card.Description>Checked before deployment.</Card.Description>
						</Card.Header>
						<Card.Content>
							<p class="text-sm text-muted-foreground">Card content with a short summary.</p>
						</Card.Content>
				</Card.Root>
				</div>
			</div>
		{/snippet}

		{#snippet RenderFormPage()}
			<form novalidate onsubmit={model.submitDemo} class="grid gap-4">
				<div>
					<h1 class="font-serif text-3xl font-semibold tracking-tight">New posting</h1>
					<p class="mt-1 max-w-2xl text-sm text-muted-foreground">Details shown to students.</p>
				</div>

				<Field.FieldSet>
					<Field.FieldGroup>
						<Field.Field>
							<Field.Label for="posting-title">Title</Field.Label>
							<Input id="posting-title" bind:value={model.demoName} placeholder="Frontend intern" />
							<Field.Description>Between 2 and 40 characters.</Field.Description>
							<Field.Error>Title is required.</Field.Error>
						</Field.Field>
						<Field.Field>
							<Field.Label for="posting-email">Contact email</Field.Label>
							<Input id="posting-email" type="email" bind:value={model.demoEmail} placeholder="you@example.com" />
							<Field.Description>Used only for posting updates.</Field.Description>
						</Field.Field>
					</Field.FieldGroup>
				</Field.FieldSet>

				<Separator />

				<div class="flex gap-2">
					<Button type="submit" disabled={model.submitting}>
						{#if model.submitting}<Spinner />{/if}
						{model.submitting ? "Saving…" : "Save posting"}
					</Button>
					<Button type="button" variant="outline">Cancel</Button>
				</div>
			</form>
		{/snippet}

		{#snippet RenderEmptyState()}
			<Empty.Root class="border border-dashed">
				<Empty.Header>
					<Empty.Media variant="icon"><HugeiconsIcon icon={Layers01Icon} class="size-6" /></Empty.Media>
					<Empty.Title>No postings yet</Empty.Title>
					<Empty.Description>Create your first posting to get started.</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<Button>New posting</Button>
				</Empty.Content>
			</Empty.Root>
		{/snippet}

		{#snippet RenderLoadingState()}
			<div class="grid gap-4" aria-hidden="true">
				<div class="grid gap-2">
					<Skeleton class="h-4 w-1/2" />
					<Skeleton class="h-4 w-3/4" />
				</div>
				<Separator />
				{#each [1, 2, 3] as row (row)}
					<div class="flex items-center gap-4">
						<Skeleton class="h-10 w-10 rounded-full" />
						<div class="grid flex-1 gap-2">
							<Skeleton class="h-4 w-3/4" />
							<Skeleton class="h-4 w-1/2" />
						</div>
						<Skeleton class="h-4 w-10" />
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderErrorState()}
			<div class="grid gap-3">
				<Alert.Root variant="destructive">
					<Alert.Title>Error</Alert.Title>
					<Alert.Description>Your session has expired. Please log in again.</Alert.Description>
				</Alert.Root>
				<div>
					<Button size="sm" variant="outline">Retry</Button>
				</div>
			</div>
		{/snippet}

		{#snippet RenderNotFound()}
			<Empty.Root class="border border-dashed">
				<Empty.Header>
					<Empty.Media variant="icon"><HugeiconsIcon icon={Layers01Icon} class="size-6" /></Empty.Media>
					<Empty.Title>404 — Page not found</Empty.Title>
					<Empty.Description>The page you’re looking for doesn’t exist or has moved.</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<a href={resolve(toAppPath("/"))} class={buttonVariants({ variant: "default" })}>Back to home</a>
				</Empty.Content>
			</Empty.Root>
		{/snippet}

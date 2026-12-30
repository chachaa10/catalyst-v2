<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { onMount } from 'svelte';
import type { Snippet } from 'svelte';

	import AscentArt from "#lib/auth/ascent-art.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { cn } from "#lib/utils.js";

	import type { SchoolDocument } from "./document-content.ts";

	interface RelatedDocument {
		description: string;
		href: string;
		label: string;
	}

	interface Props {
		children?: Snippet;
		doc: SchoolDocument;
		related?: RelatedDocument;
	}

	let { children, doc, related }: Props = $props();

	let activeSection = $state<string | null>(null);
	let scrollLock: string | null = null;
	let unlockTimer: number | undefined;

	const currentSection = $derived(
		activeSection ?? doc.sections[0]?.id ?? null
	);

	const updateHash = (id: string) => {
		const hash = `#${id}`;

		if (window.location.hash !== hash) {
			window.history.replaceState(window.history.state, "", hash);
		}
	};

	const setActive = (id: string, syncHash: boolean) => {
		activeSection = id;

		if (syncHash) {
			updateHash(id);
		}
	};

	const sectionAtViewport = (elements: readonly HTMLElement[]) => {
		const atBottom =
			window.innerHeight + window.scrollY >=
			document.documentElement.scrollHeight - 2;

		if (atBottom) {
			return elements.at(-1)?.id ?? null;
		}

		let next = elements[0]?.id ?? null;

		for (const element of elements) {
			if (element.getBoundingClientRect().top > 120) {
				break;
			}

			next = element.id;
		}

		return next;
	};

	const selectSection = (event: MouseEvent, id: string) => {
		const target = document.querySelector<HTMLElement>(`[id="${id}"]`);

		if (target === null) {
			return;
		}

		event.preventDefault();
		activeSection = id;
		scrollLock = id;

		const reduceMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)"
		).matches;

		target.scrollIntoView({
			behavior: reduceMotion ? "auto" : "smooth",
			block: "start",
		});
		updateHash(id);
		window.clearTimeout(unlockTimer);
		unlockTimer = window.setTimeout(
			() => {
				scrollLock = null;
			},
			reduceMotion ? 250 : 2500
		);
	};

	onMount(() => {
		const elements = doc.sections
			.map((section) =>
				document.querySelector<HTMLElement>(`[id="${section.id}"]`)
			)
			.filter((element): element is HTMLElement => element !== null);

		const hash = window.location.hash.slice(1);

		if (doc.sections.some((section) => section.id === hash)) {
			activeSection = hash;
		}

		let frame = 0;

		const updateFromScroll = (syncHash: boolean) => {
			if (scrollLock !== null || elements.length === 0) {
				return;
			}

			const next = sectionAtViewport(elements);

			if (next !== null) {
				setActive(next, syncHash);
			}
		};

		const onScroll = () => {
			if (scrollLock !== null) {
				window.clearTimeout(unlockTimer);
				unlockTimer = window.setTimeout(() => {
					scrollLock = null;
				}, 160);
			}

			if (frame !== 0) {
				return;
			}

			frame = window.requestAnimationFrame(() => {
				frame = 0;
				updateFromScroll(true);
			});
		};

		window.addEventListener("scroll", onScroll, { passive: true });
		updateFromScroll(false);

		return () => {
			window.removeEventListener("scroll", onScroll);
			window.clearTimeout(unlockTimer);

			if (frame !== 0) {
				window.cancelAnimationFrame(frame);
			}
		};
	});

	const sectionLinkClass = (active: boolean) =>
		cn(
			"flex items-start gap-2.5 rounded-lg px-3 py-2 text-sm leading-5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
			active
				? "bg-primary/[0.07] font-medium text-foreground"
				: "text-muted-foreground hover:bg-muted hover:text-foreground"
		);

	const sectionDotClass = (active: boolean) =>
		cn(
			"mt-1.5 size-1.5 shrink-0 rounded-full transition-colors",
			active ? "bg-primary" : "bg-border"
		);
</script>

<div
	class="doc-hero relative isolate overflow-hidden border-b border-border bg-brand-navy text-brand-on-navy"
>
	<div class="doc-hero-art pointer-events-none absolute inset-0" aria-hidden="true">
		<AscentArt />
	</div>
	<div class="doc-hero-wash pointer-events-none absolute inset-0" aria-hidden="true"></div>

	<div
		class="doc-hero-inner relative mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8"
	>
		<div class="doc-hero-grid lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
			<div class="hidden lg:block" aria-hidden="true"></div>
			<div>
				<h1
					class="max-w-[22ch] text-3xl leading-tight font-semibold tracking-tight text-balance text-brand-on-navy sm:text-4xl"
				>
					{doc.title}
				</h1>
				<p
					class="mt-4 max-w-[65ch] text-base leading-7 text-brand-on-navy-muted sm:text-lg sm:leading-8"
				>
					{doc.summary}
				</p>
				<div class="mt-6 flex flex-wrap items-center gap-2.5">
					<p
						class="inline-flex min-h-8 items-center rounded-full border border-brand-on-navy/15 bg-brand-on-navy/[0.07] px-3.5 text-xs font-medium text-brand-on-navy-subtle sm:text-sm"
					>
						Version {doc.version} · Updated {doc.updated}
					</p>
				</div>
			</div>
		</div>
	</div>
</div>

<div
	id="document-content"
	class="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12 lg:px-8"
>
	<aside class="hidden lg:block print:hidden">
		<nav
			class="sticky top-24 max-h-[calc(100svh-7rem)] overflow-y-auto"
			aria-label="Document sections"
		>
			<p
				class="px-3 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase"
			>
				On this page
			</p>
			<ul class="mt-2 flex flex-col gap-0.5">
				{#each doc.sections as section (section.id)}
					<li>
						<a
							href={`#${section.id}`}
							onclick={(event) => {
								selectSection(event, section.id);
							}}
							aria-current={currentSection === section.id ? "location" : undefined}
							class={sectionLinkClass(currentSection === section.id)}
						>
							<span
								class={sectionDotClass(currentSection === section.id)}
								aria-hidden="true"
							></span>
							<span class="min-w-0">{section.title}</span>
						</a>
					</li>
				{/each}
			</ul>
		</nav>
	</aside>

	<div class="flex min-w-0 flex-col gap-8">
		{@render children?.()}

		<article class="min-w-0">
			{#each doc.sections as section (section.id)}
				<section
					id={section.id}
					class="scroll-mt-24 border-t border-border/70 py-6 first:border-t-0 first:pt-0 last:pb-0"
				>
					<h2 class="text-lg font-semibold tracking-tight text-balance sm:text-xl">
						{section.title}
					</h2>

					{#if section.paragraphs}
						<div class="mt-3 flex max-w-[68ch] flex-col gap-3">
							{#each section.paragraphs as paragraph (paragraph.slice(0, 40))}
								<p class="text-[0.95rem] leading-7 text-foreground/90">
									{paragraph}
								</p>
							{/each}
						</div>
					{/if}

					{#if section.bullets}
						<ul class="mt-4 flex max-w-[68ch] flex-col gap-2.5">
							{#each section.bullets as bullet (bullet)}
								<li
									class="relative pl-5 text-[0.95rem] leading-7 text-foreground/90 before:absolute before:top-[0.65rem] before:left-0 before:size-1.5 before:rounded-full before:bg-primary"
								>
									{bullet}
								</li>
							{/each}
						</ul>
					{/if}

					{#if section.note}
						<div
							class="mt-4 flex max-w-[68ch] items-start gap-2.5 rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm leading-6 text-muted-foreground"
						>
							<HugeiconsIcon
								icon={InformationCircleIcon}
								class="mt-0.5 size-4 shrink-0 text-primary"
								aria-hidden="true"
							/>
							<p>
								{#if section.noteLabel}
									<span class="font-medium text-foreground">{section.noteLabel}: </span>
								{/if}
								{section.note}
							</p>
						</div>
					{/if}
				</section>
			{/each}
		</article>

		{#if related}
			<aside
				class="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6 print:hidden"
				aria-label="Related document"
			>
				<div class="flex items-start gap-3.5">
					<span
						class="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={BookOpen01Icon} class="size-5" />
					</span>
					<div>
						<p class="font-semibold tracking-tight">{related.label}</p>
						<p class="mt-1 max-w-[54ch] text-sm leading-6 text-muted-foreground">
							{related.description}
						</p>
					</div>
				</div>

				<Button href={related.href} variant="outline" class="shrink-0">
					Open document
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						data-icon="inline-end"
						aria-hidden="true"
					/>
				</Button>
			</aside>
		{/if}
	</div>
</div>

<style>
	.doc-hero-art {
		--auth-step-a: var(--brand-step-a);
		--auth-step-b: var(--brand-step-b);
		--auth-step-c: var(--brand-step-c);
		--auth-trace: var(--brand-trace);
		--auth-gold: var(--brand-gold);
		opacity: 0.72;
	}

	.doc-hero-art :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
	}

	.doc-hero-wash {
		background: linear-gradient(
			90deg,
			var(--brand-navy) 0%,
			color-mix(in srgb, var(--brand-navy) 92%, transparent) 40%,
			color-mix(in srgb, var(--brand-navy) 36%, transparent) 100%
		);
	}

	@media (max-width: 639px) {
		.doc-hero-wash {
			background: linear-gradient(
				180deg,
				color-mix(in srgb, var(--brand-navy) 86%, transparent) 0%,
				color-mix(in srgb, var(--brand-navy) 94%, transparent) 100%
			);
		}
	}

	@media print {
		.doc-hero {
			background: Canvas !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		.doc-hero-art,
		.doc-hero-wash {
			display: none !important;
		}

		.doc-hero-inner {
			max-width: none !important;
			padding: 0 0 1rem !important;
		}

		.doc-hero-grid {
			display: block !important;
		}

		.doc-hero :global(h1),
		.doc-hero :global(p) {
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		#document-content {
			display: block !important;
			max-width: none !important;
			padding: 1rem 0 !important;
		}

		#document-content :global(*) {
			background: transparent !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		#document-content :global(section) {
			break-inside: avoid-page;
		}

		#document-content :global(h2) {
			break-after: avoid;
		}
	}
</style>

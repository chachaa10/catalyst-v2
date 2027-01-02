<script lang="ts">
	import Chat01Icon from "@hugeicons/core-free-icons/Chat01Icon";
	import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
	import DatabaseIcon from "@hugeicons/core-free-icons/DatabaseIcon";
	import FormIcon from "@hugeicons/core-free-icons/FormIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
	import MousePointer01Icon from "@hugeicons/core-free-icons/MousePointer01Icon";
	import SidebarLeftIcon from "@hugeicons/core-free-icons/SidebarLeftIcon";
	import SwatchIcon from "@hugeicons/core-free-icons/SwatchIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import type { DesignSystemCatalogModel, DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head, model = $bindable() }: { demo: DemoSnippet; head: HeadSnippet; model: DesignSystemCatalogModel } = $props();
</script>

		<section>
			{@render head("foundations", "Foundations", "Color tokens, radius, and typography from the b1FQgLzTM preset. IBM Plex Sans, Serif, and Mono are self-hosted. Enum state tones map Catalyst status values to badge colors. Each program carries its own distinctive color pair.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo(
					"Color tokens",
					RenderTokens
				)}
				{@render demo("Radius and typography", RenderType)}
			</div>

			<div class="mt-4">
				{@render demo("Font families — usage guide", RenderFonts)}
			</div>

			<div class="mt-4">
				{@render demo("Font scale", RenderFontScale)}
			</div>

			<div class="mt-4">
				{@render demo("Spacing scale", RenderSpacing)}
			</div>

			<div class="mt-4">
				{@render demo("Elevation and z-index", RenderElevation)}
			</div>

			<div class="mt-4">
				{@render demo("Motion", RenderMotion)}
			</div>

			<div class="mt-4">
				{@render demo("Iconography", RenderIconography)}
			</div>

			<div class="mt-4">
				{@render demo("Brand assets", RenderBrand)}
			</div>

			<div class="mt-4">
				{@render demo("Enum state tokens", RenderStateTokens)}
			</div>

			<div class="mt-4">
				{@render demo("Program tokens", RenderProgramTokens)}
			</div>

			<div class="mt-4">
				{@render demo("Status enum mapping", RenderStatusEnums)}
			</div>

			<div class="mt-4">
				{@render demo("Role tokens", RenderRoles)}
			</div>

			<div class="mt-4">
				{@render demo("Requirement stage and announcement scope tokens", RenderStageScope)}
			</div>

			<div class="mt-4">
				{@render demo("Text styles", RenderTextRecipes)}
			</div>

			<div class="mt-4">
				{@render demo("Choosing components", RenderComponentChoice)}
			</div>

			<div class="mt-4">
				{@render demo("Accessibility", RenderA11y)}
			</div>

			<div class="mt-4">
				{@render demo("Chart colors", RenderChartSemantics)}
			</div>
		</section>

		{#snippet RenderTokens()}
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
				{#each model.colorTokens as [label, token] (token)}
					<div>
						<div
							class="ds-color-swatch h-10 rounded-md border"
							style="--ds-color: var({token})"
						></div>
						<p class="mt-1.5 font-mono text-[11px] text-muted-foreground">{label}</p>
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderType()}
			<div class="space-y-3">
				<div class="flex flex-wrap items-end gap-3">
					<div class="rounded-md bg-primary p-3 text-primary-foreground">radius default</div>
					<div class="rounded-sm bg-secondary p-3 text-secondary-foreground">radius sm</div>
					<div class="rounded-xl bg-secondary p-3 text-secondary-foreground">radius xl</div>
					<div class="rounded-2xl bg-secondary p-3 text-secondary-foreground">radius 2xl</div>
				</div>
				<Separator />
				<div class="space-y-1">
					<p class="text-4xl font-bold tracking-tight">IBM Plex Sans — heading</p>
					<p class="font-serif text-2xl">IBM Plex Serif — display and long-form reading.</p>
					<p class="text-lg">Large text sample for page titles and hero lines.</p>
					<p class="text-base">Body text used across Catalyst screens and forms.</p>
					<p class="text-sm text-muted-foreground">Small muted text for descriptions.</p>
					<p class="font-mono text-sm">font-mono sample — slugs, IDs, and code.</p>
				</div>
			</div>
		{/snippet}

		{#snippet RenderFonts()}
			<div class="grid gap-4 sm:grid-cols-3">
				<div class="rounded-md border p-3">
					<p class="font-mono text-[11px] text-muted-foreground">--font-sans</p>
					<p class="mt-2 font-sans text-lg">IBM Plex Sans</p>
					<p class="mt-1 font-sans text-sm text-muted-foreground">
						The quick brown fox jumps over the lazy dog.
					</p>
					<div class="mt-2 flex gap-3 font-sans text-base">
						<span class="font-normal">Ag</span>
						<span class="font-medium">Ag</span>
						<span class="font-semibold">Ag</span>
						<span class="font-bold">Ag</span>
					</div>
					<Separator class="my-3" />
					<p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Use for</p>
					<ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm">
						<li>Default UI text: body copy, form labels and inputs</li>
						<li>Buttons, navigation, menus, and badges</li>
						<li>Table cells and descriptions written as prose</li>
					</ul>
					<p class="mt-2 text-xs text-muted-foreground">
						<span class="font-semibold">Avoid:</span> identifiers and code — use Mono.
					</p>
				</div>
				<div class="rounded-md border p-3">
					<p class="font-mono text-[11px] text-muted-foreground">--font-serif</p>
					<p class="mt-2 font-serif text-lg">IBM Plex Serif</p>
					<p class="mt-1 font-serif text-sm text-muted-foreground">
						The quick brown fox jumps over the lazy dog.
					</p>
					<div class="mt-2 flex gap-3 font-serif text-base">
						<span class="font-normal">Ag</span>
						<span class="font-medium">Ag</span>
						<span class="font-semibold">Ag</span>
						<span class="font-bold">Ag</span>
					</div>
					<Separator class="my-3" />
					<p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Use for</p>
					<ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm">
						<li>Section and page headings</li>
						<li>Long-form reading: announcements, narratives, descriptions</li>
						<li>Editorial emphasis and pull quotes</li>
					</ul>
					<p class="mt-2 text-xs text-muted-foreground">
						<span class="font-semibold">Avoid:</span> buttons, controls, and dense small text.
					</p>
				</div>
				<div class="rounded-md border p-3">
					<p class="font-mono text-[11px] text-muted-foreground">--font-mono</p>
					<p class="mt-2 font-mono text-lg">IBM Plex Mono</p>
					<p class="mt-1 font-mono text-sm text-muted-foreground">
						The quick brown fox jumps over the lazy dog.
					</p>
					<div class="mt-2 flex gap-3 font-mono text-base">
						<span class="font-normal">Ag</span>
						<span class="font-medium">Ag</span>
						<span class="font-semibold">Ag</span>
						<span class="font-bold">Ag</span>
					</div>
					<Separator class="my-3" />
					<p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Use for</p>
					<ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm">
						<li>IDs and codes: student/employee IDs, program codes, slugs</li>
						<li>Status values, settings and flag keys in admin/audit views</li>
						<li>Standalone numbers: hours, quotas, timestamps, file sizes</li>
						<li>Token names and labels in this catalog</li>
					</ul>
					<p class="mt-2 text-xs text-muted-foreground">
						<span class="font-semibold">Avoid:</span> paragraphs, headings, and buttons meant to be read as prose.
					</p>
				</div>
			</div>
			<p class="mt-3 text-sm text-muted-foreground">
				Rule of thumb — prose → Sans, display and long-form → Serif, data and code → Mono.
			</p>
		{/snippet}

		{#snippet RenderFontScale()}
			<div>
				{#each [
					["text-xs", "0.75rem", "12px", "1rem", "Captions, meta, timestamps"],
					["text-sm", "0.875rem", "14px", "1.25rem", "Secondary text, sidebar, dense tables"],
					["text-base", "1rem", "16px", "1.5rem", "Body text and form inputs (default)"],
					["text-lg", "1.125rem", "18px", "1.75rem", "Lead paragraphs, emphasized body"],
					["text-xl", "1.25rem", "20px", "1.75rem", "Card titles, subheadings"],
					["text-2xl", "1.5rem", "24px", "2rem", "Section headings (Serif)"],
					["text-3xl", "1.875rem", "30px", "2.25rem", "Page titles (Serif)"],
					["text-4xl", "2.25rem", "36px", "2.5rem", "Display / hero lines only"],
				] as [token, rem, px, lh, use] (token)}
					<div class="flex items-baseline gap-4 border-b py-2 last:border-b-0">
						<span class="w-40 shrink-0 font-mono text-[11px] leading-relaxed text-muted-foreground">
							{token}<br />{rem} · {px} · lh {lh}
						</span>
						<p class="min-w-0 flex-1 truncate {token}">Catalyst OJT</p>
						<span class="hidden w-52 shrink-0 text-sm text-muted-foreground md:block">{use}</span>
					</div>
				{/each}
				<p class="mt-3 text-xs text-muted-foreground">
Rule of thumb — xs/sm for captions and secondary text, base for body, lg/xl for emphasis and card titles, 2xl/3xl for section and page headings, 4xl for display only. Anything larger is marketing scale and intentionally not shown; app UI never goes past 4xl.
			</p>
			</div>
		{/snippet}

		{#snippet RenderSpacing()}
			<div>
				{#each [
					["spacing-1", "0.25rem", "4px", "Tight inline gaps, icon-to-label"],
					["spacing-1.5", "0.375rem", "6px", "Menu item inner padding"],
					["spacing-2", "0.5rem", "8px", "Chip padding, dense stack gaps"],
					["spacing-2.5", "0.625rem", "10px", "Input padding"],
					["spacing-3", "0.75rem", "12px", "Card inner gaps, field stacks"],
					["spacing-4", "1rem", "16px", "Default — button padding, section stacks, card padding"],
					["spacing-5", "1.25rem", "20px", "Roomy card padding"],
					["spacing-6", "1.5rem", "24px", "Section separation, page padding"],
					["spacing-8", "2rem", "32px", "Large section separation"],
					["spacing-10", "2.5rem", "40px", "Hero and page-top rhythm"],
					["spacing-12", "3rem", "48px", "Page top/bottom margins"],
					["spacing-16", "4rem", "64px", "Marketing-scale separations (rare in app UI)"],
				] as [token, rem, px, use] (token)}
					<div class="flex items-center gap-4 border-b py-2 last:border-b-0">
						<span class="w-36 shrink-0 font-mono text-[11px] leading-relaxed text-muted-foreground">
							{token}<br />{rem} · {px}
						</span>
						<span class="ds-spacing-bar h-2.5 shrink-0 rounded-sm bg-primary" style="--ds-width: {rem}"></span>
						<span class="text-sm text-muted-foreground">{use}</span>
					</div>
				{/each}
				<p class="mt-3 text-xs text-muted-foreground">
					Rule of thumb — 4px base unit: spacing-1–3 inside dense controls, spacing-4–6 for layout stacks, spacing-8+ only between page sections. Tailwind spacing is dynamic; any multiple of 0.5 works.
				</p>
			</div>
		{/snippet}

		{#snippet RenderElevation()}
			<div>
				<div class="grid grid-cols-4 gap-4 lg:grid-cols-8">
					{#each [["none", "shadow-none"], ["2xs", "shadow-2xs"], ["xs", "shadow-xs"], ["sm", "shadow-sm"], ["md", "shadow-md"], ["lg", "shadow-lg"], ["xl", "shadow-xl"], ["2xl", "shadow-2xl"]] as [name, cls] (name)}
						<div>
							<div class="h-14 rounded-md border bg-card {cls}"></div>
							<p class="mt-1.5 font-mono text-[11px] text-muted-foreground">shadow-{name}</p>
						</div>
					{/each}
				</div>
				<Separator class="my-4" />
				<div class="grid gap-2">
					{#each [["--z-sidebar", "10", "App sidebar and its rail"], ["--z-topbar", "40", "Sticky top bar"], ["--z-overlay", "50", "Dropdowns, popovers, selects, dialogs, sheets, tooltips"], ["sonner", "top", "Toast notifications always above overlays"]] as [token, z, use] (token)}
						<div class="flex items-baseline gap-3 text-sm">
							<span class="w-28 shrink-0 font-mono text-[11px] text-muted-foreground">{token}</span>
							<span class="w-10 shrink-0 font-mono text-[11px]">{z}</span>
							<span class="text-muted-foreground">{use}</span>
						</div>
				{/each}
				</div>
				<p class="mt-3 text-xs text-muted-foreground">
					Rule of thumb — a surface may only shadow onto layers beneath it: shadow-sm/md for resting cards, lg+ only for floating overlays. If two overlays compete, raise the z token; never add ad-hoc z-index.
				</p>
			</div>
		{/snippet}

		{#snippet RenderMotion()}
			<div>
				<div class="space-y-2">
					{#each [
						["--duration-fast", "150ms", "var(--duration-fast)", "var(--ease-smooth)", "Hover states, icon swaps"],
						["--duration-base", "250ms", "var(--duration-base)", "var(--ease-smooth)", "Fades, popovers, small movements"],
						["--duration-slow", "350ms", "var(--duration-slow)", "var(--ease-smooth)", "Sidebar width, layout shifts"],
						["--ease-standard", "cubic-bezier(0.4,0,0.2,1)", "var(--duration-base)", "var(--ease-standard)", "Generic library transitions"],
					] as [token, value, dur, ease, use] (token)}
						<div class="flex items-center gap-3">
							<span class="w-44 shrink-0 font-mono text-[11px] leading-relaxed text-muted-foreground">
								{token}: {value}
							</span>
							<span class="relative h-8 flex-1 overflow-hidden rounded-md bg-muted">
								<span
									class="ds-motion-dot absolute top-1 left-1 size-6 rounded bg-primary"
									style="--ds-transform: translateX({model.motionOn ? '10rem' : '0'}); --ds-duration: {dur}; --ds-ease: {ease}"
								></span>
							</span>
							<span class="hidden w-48 shrink-0 text-sm text-muted-foreground md:block">{use}</span>
						</div>
					{/each}
				</div>
				<div class="mt-3 flex flex-wrap items-center gap-3">
					<Button size="sm" onclick={() => (model.motionOn = !model.motionOn)}>
						{model.motionOn ? "Replay back" : "Play"} motion
					</Button>
					<p class="min-w-0 flex-1 text-xs text-muted-foreground">
						Rule of thumb — hovers and fades stay at or under 200ms; layout movement runs 300–350ms on --ease-smooth; no bounce or elastic easing in app UI. Always honor prefers-reduced-motion. Never transition scrollbar-color (WebKit flicker).
					</p>
				</div>
			</div>
		{/snippet}

		{#snippet RenderIconography()}
			<div>
				<div class="grid grid-cols-4 gap-3 sm:grid-cols-8">
					{#each ([[SwatchIcon, "Swatch"], [MousePointer01Icon, "Pointer"], [FormIcon, "Form"], [Compass01Icon, "Compass"], [Layers01Icon, "Layers"], [Message01Icon, "Message"], [DatabaseIcon, "Database"], [Chat01Icon, "Chat"]] as const) as [icon, name] (name)}
						<div class="flex flex-col items-center gap-1.5 rounded-md border p-3">
							<HugeiconsIcon icon={icon} class="size-6" />
							<span class="font-mono text-[11px] text-muted-foreground">{name}</span>
						</div>
					{/each}
				</div>
				<Separator class="my-4" />
				<div class="grid gap-4 text-sm sm:grid-cols-3">
					<div>
						<p class="font-mono text-[11px] text-muted-foreground">16px · inline</p>
						<p class="mt-1.5 flex items-center gap-2">
							<HugeiconsIcon icon={Compass01Icon} class="size-4" /> Navigation item
						</p>
					</div>
					<div>
						<p class="font-mono text-[11px] text-muted-foreground">20px · toolbar</p>
						<p class="mt-1.5 flex items-center gap-2">
							<HugeiconsIcon icon={SidebarLeftIcon} class="size-5" /> Sidebar toggle
						</p>
					</div>
					<div>
						<p class="font-mono text-[11px] text-muted-foreground">24px · feature</p>
						<p class="mt-1.5 flex items-center gap-2">
							<HugeiconsIcon icon={Layers01Icon} class="size-6" /> Empty states
						</p>
					</div>
				</div>
				<ul class="mt-3 list-disc space-y-1 pl-4 text-sm">
					<li>One set only — Hugeicons via HugeiconsIcon. Never mix icon libraries, emoji, or inline SVGs.</li>
					<li>16px inside controls and menus, 20px in toolbars, 24px for feature and empty-state icons.</li>
					<li>Keep the default stroke at every size; change size only with the size-* class.</li>
					<li>Icon-to-label gap is spacing-2. Icon-only buttons need an aria-label, plus a tooltip when the text label is hidden (collapsed rail).</li>
					<li>Never rotate, flip, recolor, or stretch an icon to fake a direction or state — pick the correct glyph.</li>
				</ul>
			</div>
		{/snippet}

		{#snippet RenderBrand()}
			<div>
				<div class="flex flex-wrap items-end gap-6">
					<div class="flex items-end gap-3">
						{#each [24, 32, 48, 64] as size (size)}
							<figure>
								<img
									src="/catalyst-logo.png"
									alt="Catalyst logo"
									style="--ds-size: {size}px"
									class="ds-brand-mark object-contain"
								/>
								<figcaption class="mt-1 text-center font-mono text-[11px] text-muted-foreground">
									{size}px
								</figcaption>
							</figure>
						{/each}
					</div>
					<div>
						<div class="rounded-md bg-neutral-900 p-3">
							<img src="/catalyst-logo.png" alt="" class="size-12 object-contain" />
						</div>
						<p class="mt-1 text-center font-mono text-[11px] text-muted-foreground">on dark</p>
					</div>
					<div>
						<div class="w-fit border border-dashed p-3">
							<img src="/catalyst-logo.png" alt="" class="size-12 object-contain" />
						</div>
						<p class="mt-1 text-center font-mono text-[11px] text-muted-foreground">clearspace = ¼ width</p>
					</div>
				</div>
				<Separator class="my-4" />
				<div class="flex flex-wrap gap-6">
					<div>
						<img src="/catalyst-logo.png" alt="" class="size-12 scale-x-150 object-contain" />
						<p class="mt-1 font-mono text-[11px] text-destructive">Don’t stretch</p>
					</div>
					<div>
						<img src="/catalyst-logo.png" alt="" class="size-12 rotate-12 object-contain" />
						<p class="mt-1 font-mono text-[11px] text-destructive">Don’t rotate</p>
					</div>
					<div>
						<img src="/catalyst-logo.png" alt="" class="size-12 object-contain sepia" />
						<p class="mt-1 font-mono text-[11px] text-destructive">Don’t recolor</p>
					</div>
				</div>
				<ul class="mt-3 list-disc space-y-1 pl-4 text-sm">
					<li>Source of truth: public/catalyst-logo.png, served at /catalyst-logo.png. The 128×128 transparent file keeps edges crisp up to 64px and works on light and dark surfaces — never use the white-background variants inside the UI.</li>
					<li>Minimum size 24px; keep clearspace of at least a quarter of the logo width on every side.</li>
					<li>Official files only — no redraws, tracing, or AI-regenerated marks.</li>
				</ul>
			</div>
		{/snippet}

		{#snippet RenderTextRecipes()}
			<div>
				{#each [
					["Page title", "font-serif text-3xl font-semibold tracking-tight", "Design system"],
					["Section heading", "font-serif text-2xl font-semibold", "Foundations"],
					["Card title", "text-base font-semibold", "Weekly reports"],
					["Lead", "text-lg text-muted-foreground", "Stay on track with your OJT hours."],
					["Body", "text-base", "Submit your weekly report every Friday."],
					["Body small", "text-sm", "Rendered 212 of 300 required hours."],
					["Caption", "text-xs text-muted-foreground", "Updated 2h ago"],
					["Label", "text-sm font-medium", "Email address"],
					["Data", "font-mono text-sm", "2026-00123 · pending_activation"],
				] as [name, recipe, sample] (name)}
					<div class="flex items-baseline gap-4 border-b py-2 last:border-b-0">
						<span class="w-52 shrink-0">
							<span class="block text-sm font-medium">{name}</span>
							<span class="mt-0.5 block font-mono text-[11px] break-all text-muted-foreground">{recipe}</span>
						</span>
						<p class="min-w-0 flex-1 truncate {recipe}">{sample}</p>
					</div>
				{/each}
				<p class="mt-3 text-xs text-muted-foreground">
					Rule of thumb — headings are Serif, UI and body text is Sans, data is Mono. Never invent sizes between steps; pick the nearest recipe.
				</p>
			</div>
		{/snippet}

		{#snippet RenderComponentChoice()}
			<div>
				{#each [
					["Dialog / Sheet / Drawer", "Dialog for focused confirmations and short forms; Sheet for side details and filter panels; Drawer for bottom-anchored actions on small screens.", "Don't stack a Sheet inside a Dialog, or use a modal for non-blocking information — use Popover."],
					["Popover / DropdownMenu / Select", "Popover for anchored rich content; DropdownMenu for actions; Select inside forms for a single choice.", "Don't build a form picker from DropdownMenu, or put destructive actions in a Select."],
					["Sonner toast / Alert / Field error", "Toast for the transient outcome of an action; Alert for persistent page-level conditions; field error for per-input validation.", "Don't announce form errors only via toast — users lose the link to the field."],
					["Skeleton / Spinner", "Skeleton when the final layout is known (lists, cards, pages); Spinner for unknown or short waits inside buttons.", "Don't spin a whole page when placeholders are possible."],
					["Table / Item list / Cards", "Table for dense comparable records (admin views, audits); Item for touch-friendly rows; Cards for rich media summaries.", "Don't squeeze prose or actions into table cells on mobile — switch patterns."],
				] as [title, when, avoid] (title)}
					<div class="grid gap-1 border-b py-3 last:border-b-0 sm:grid-cols-[13rem_1fr_1fr] sm:gap-4">
						<p class="text-sm font-medium">{title}</p>
						<p class="text-sm">{when}</p>
						<p class="text-sm text-muted-foreground"><span class="font-semibold text-foreground">Avoid:</span> {avoid}</p>
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderA11y()}
			<div>
				<p class="font-mono text-[11px] text-muted-foreground">Keyboard focus — tab through this row</p>
				<div class="mt-2 flex flex-wrap items-center gap-2">
					<Button>Default action</Button>
					<Button variant="outline">Outline</Button>
					<Button variant="ghost">Ghost</Button>
					<a
						href="#foundations"
						class="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
					>
						Text link
					</a>
				</div>
				<p class="mt-2 text-xs text-muted-foreground">
					Every interactive element shows a visible focus ring. Never remove outlines globally; custom clickables must add focus-visible ring utilities.
				</p>
				<Separator class="my-4" />
				<p class="font-mono text-[11px] text-muted-foreground">State token contrast — ink on soft (WCAG)</p>
				<div class="mt-2 grid gap-2">
					{#each [
						["Success", "8.36", "7.42", "bg-(--state-success-soft) text-(--state-success-ink)"],
						["Info", "7.40", "6.31", "bg-(--state-info-soft) text-(--state-info-ink)"],
						["Warning", "6.69", "7.17", "bg-(--state-warning-soft) text-(--state-warning-ink)"],
						["Danger", "7.03", "5.79", "bg-(--state-danger-soft) text-(--state-danger-ink)"],
						["Neutral", "7.54", "7.81", "bg-(--state-neutral-soft) text-(--state-neutral-ink)"],
					] as [name, light, dark, cls] (name)}
						<div class="flex flex-wrap items-center gap-3 text-sm">
							<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {cls}">{name}</span>
							<span class="font-mono text-[11px] text-muted-foreground">light {light}:1</span>
							<span class="font-mono text-[11px] text-muted-foreground">dark {dark}:1</span>
							<span class="text-xs font-medium text-(--state-success-ink)">AA pass</span>
						</div>
					{/each}
				</div>
				<p class="mt-2 text-xs text-muted-foreground">
					Measured from the app.css oklch tokens. All five tones pass WCAG AA for normal text (≥ 4.5:1) in both modes. Text always sits ink-on-soft (never soft-on-ink) — and status is never color alone; chips carry the value as text.
				</p>
				<Separator class="my-4" />
				<p class="font-mono text-[11px] text-muted-foreground">Touch targets</p>
				<div class="mt-2 flex flex-wrap items-end gap-5">
					<div class="text-center">
						<Button size="icon" class="size-8">32</Button>
						<p class="mt-1 font-mono text-[11px] text-muted-foreground">32px · dense desktop & rail only</p>
					</div>
					<div class="text-center">
						<Button size="icon" class="size-11">44</Button>
						<p class="mt-1 font-mono text-[11px] text-muted-foreground">44px · minimum for touch actions</p>
					</div>
				</div>
				<ul class="mt-4 list-disc space-y-1 pl-4 text-sm">
					<li>Keyboard: dialogs and sheets trap focus and close with Esc; menus navigate with arrow keys; the sidebar toggles with Ctrl/Cmd+B.</li>
					<li>Icon-only controls need an aria-label — including the sidebar toggle and collapsed-rail items (tooltips carry the name visually).</li>
					<li>Errors are text tied to their field, never a red border alone. Decorative icons are aria-hidden; meaningful images get alt text (duplicated wordmarks get alt="").</li>
					<li>Every animation must honor prefers-reduced-motion, and the UI must stay fully usable with motion off.</li>
					<li>Esc closes the topmost overlay and never confirms an action; hover-only reveals are forbidden — anything reachable by hover must also work by keyboard.</li>
					<li>Anchor targets sit clear of the sticky top bar (scroll-mt-36 on headings), and focus moves deliberately: into dialogs on open, back to the trigger on close, to the first invalid field on a failed submit.</li>
				</ul>
			</div>
		{/snippet}

		{#snippet RenderChartSemantics()}
			<div>
				<div class="flex h-28 items-end gap-2">
					{#each [[64, "var(--chart-1)"], [96, "var(--chart-2)"], [48, "var(--chart-3)"], [80, "var(--chart-4)"], [56, "var(--chart-5)"]] as [h, c] (c)}
						<span class="ds-chart-bar flex-1 rounded-t-md" style="--ds-height: {h}px; --ds-bg: {c}"></span>
					{/each}
				</div>
				<div class="mt-2 grid grid-cols-5 gap-2">
					{#each [1, 2, 3, 4, 5] as n (n)}
						<span class="text-center font-mono text-[11px] text-muted-foreground">--chart-{n}</span>
					{/each}
				</div>
				<ul class="mt-3 list-disc space-y-1 pl-4 text-sm">
					<li>Categorical series (comparing groups) → --chart-1…5 in order. Chart hues carry no meaning; never map one to a status.</li>
					<li>Status or outcome data → state tones (success/info/warning/danger/neutral), so chart colors match the chips on the same screen.</li>
					<li>Single series → primary or foreground. Reserve the palette for comparisons.</li>
					<li>Label values directly on the chart. Color is never the only encoding — check grayscale readability and never rely on red-vs-green alone.</li>
				</ul>
			</div>
		{/snippet}

		{#snippet RenderStateTokens()}
			<div class="grid gap-3">
				{#each model.stateTones as tone (tone.name)}
					<div class="rounded-md p-3 {tone.classes}">
						<div class="flex flex-wrap items-baseline justify-between gap-2">
							<p class="text-sm font-semibold capitalize">{tone.name}</p>
							<p class="font-mono text-[11px] opacity-80">{tone.tokens}</p>
						</div>
						<div class="mt-2 flex flex-wrap gap-1.5">
							{#each tone.values as value (value)}
								<span class="rounded-full bg-background/60 px-2 py-0.5 text-xs font-medium">
									{value}
								</span>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderProgramTokens()}
			<div class="grid gap-3">
				<div class="flex flex-wrap gap-2">
					{#each model.programs as program (program.code)}
						<span
							class="ds-token-chip rounded-full px-3 py-1 font-mono text-sm font-semibold"
							style="--ds-bg: var(--program-{program.code.toLowerCase()}-soft); --ds-fg: var(--program-{program.code.toLowerCase()}-ink)"
						>
							{program.code}
						</span>
					{/each}
				</div>
				<ul class="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
					{#each model.programs as program (program.code)}
						<li class="flex items-center gap-2 text-sm">
							<span
								class="ds-token-dot h-3 w-3 shrink-0 rounded-full border"
								style="--ds-bg: var(--program-{program.code.toLowerCase()}-soft)"
							></span>
							<span class="font-mono text-xs">{program.code}</span>
							<span class="text-muted-foreground">{program.name}</span>
							<span class="ml-auto font-mono text-[11px] text-muted-foreground opacity-70">
								--program-{program.code.toLowerCase()}-soft
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{/snippet}

		{#snippet RenderStatusEnums()}
			<div class="grid gap-4 sm:grid-cols-2">
				{#each model.statusEnumMap as group (group.name)}
					<div>
						<p class="font-mono text-xs text-muted-foreground">{group.name}</p>
						<div class="mt-1.5 flex flex-wrap gap-1.5">
							{#each group.values as entry (entry.value)}
								<span
									class="rounded-full px-2 py-0.5 font-mono text-xs font-medium {model.toneClasses[entry.tone]}"
								>
									{entry.value.replaceAll("_", " ")}
								</span>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderRoles()}
			<div class="grid gap-3">
				<div class="flex flex-wrap gap-2">
					{#each model.roles as role (role.slug)}
						<span
							class="ds-token-chip rounded-full px-3 py-1 text-sm font-semibold"
							style="--ds-bg: var(--role-{role.slug}-soft); --ds-fg: var(--role-{role.slug}-ink)"
						>
							{role.label}
						</span>
					{/each}
				</div>
				<ul class="grid gap-1.5 sm:grid-cols-2">
					{#each model.roles as role (role.slug)}
						<li class="flex items-center gap-2 text-sm">
							<span
								class="ds-token-dot h-3 w-3 shrink-0 rounded-full border"
								style="--ds-bg: var(--role-{role.slug}-soft)"
							></span>
							<span>{role.label}</span>
							<span class="ml-auto font-mono text-[11px] text-muted-foreground opacity-70">
								--role-{role.slug}-soft / --role-{role.slug}-ink
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{/snippet}

		{#snippet RenderStageScope()}
			<div class="grid gap-5">
				<div>
					<p class="font-mono text-xs text-muted-foreground">RequirementStage</p>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						{#each model.requirementStages as stage (stage.slug)}
							<span
								class="ds-token-chip rounded-full px-3 py-1 text-sm font-semibold"
								style="--ds-bg: var(--stage-{stage.slug}-soft); --ds-fg: var(--stage-{stage.slug}-ink)"
							>
								{stage.label}
							</span>
						{/each}
					</div>
				</div>
				<div>
					<p class="font-mono text-xs text-muted-foreground">AnnouncementScopeType</p>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						{#each model.announcementScopes as scope (scope.slug)}
							<span
								class="ds-token-chip rounded-full px-3 py-1 text-sm font-semibold"
								style="--ds-bg: var(--scope-{scope.slug}-soft); --ds-fg: var(--scope-{scope.slug}-ink)"
							>
								{scope.label}
							</span>
						{/each}
					</div>
				</div>
			</div>
		{/snippet}

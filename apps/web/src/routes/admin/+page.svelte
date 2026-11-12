<script lang="ts">
  import {
  accentBar,
  accentChip,
  accentSurface,
  accentText,
} from "#lib/ui/accent.ts"
  import type { Accent } from "#lib/ui/accent.ts"
  import ActionLink from "#lib/ui/action-link.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import IconTile from "#lib/ui/icon-tile.svelte"
  import type { IconName } from "#lib/ui/icons.ts"
  import Panel from "#lib/ui/panel.svelte"
  import SectionHeading from "#lib/ui/section-heading.svelte"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  interface QuickAction {
    accent: Accent
    description: string
    href: string
    icon: IconName
    label: string
  }

  interface LaterCard {
    icon: IconName
    label: string
    phase: "B" | "C"
  }

  const quickActions: QuickAction[] = [
    {
      accent: "blue",
      description: "Add one student and invite the account.",
      href: "/admin/students/new",
      icon: "graduation-cap",
      label: "Create student",
    },
    {
      accent: "amber",
      description: "Upload the registrar list for one term.",
      href: "/admin/students/import",
      icon: "upload",
      label: "Import students",
    },
    {
      accent: "green",
      description: "Open a new academic term.",
      href: "/admin/terms/new",
      icon: "calendar",
      label: "Create term",
    },
    {
      accent: "plum",
      description: "Add a section to the active term.",
      href: "/admin/sections/new",
      icon: "layers",
      label: "Create section",
    },
    {
      accent: "blue",
      description: "Connect a course, adviser, and schedule.",
      href: "/admin/section-courses/new",
      icon: "book-open",
      label: "Add section course",
    },
    {
      accent: "green",
      description: "Decide company, membership, and MOA requests.",
      href: "/admin/approvals",
      icon: "check-square",
      label: "Review approvals",
    },
  ]

  const laterCards: LaterCard[] = [
    { icon: "building", label: "Pending company accounts", phase: "B" },
    { icon: "building", label: "Suspended companies", phase: "B" },
    { icon: "users", label: "Pending memberships", phase: "B" },
    { icon: "file-text", label: "MOAs expiring in 30 days", phase: "B" },
    { icon: "badge-check", label: "Rejected cases", phase: "B" },
    { icon: "briefcase", label: "Placements ending in 14 days", phase: "B" },
    { icon: "inbox", label: "Pending data requests", phase: "C" },
    { icon: "history", label: "Recent audit events", phase: "C" },
  ]

  const statAccents: Record<string, Accent> = {
    "Active term": "amber",
    Advisers: "green",
    Auditors: "plum",
    Students: "blue",
  }

  const statIcons: Record<string, IconName> = {
    "Active term": "calendar",
    Advisers: "users",
    Auditors: "shield",
    Students: "graduation-cap",
  }

  const phaseAccent = (phase: "B" | "C") => (phase === "B" ? "blue" : "plum")
</script>

<svelte:head>
  <title>Dashboard · Admin · Catalyst</title>
  <meta
    name="description"
    content="Admin dashboard with the active term, account counts, and quick actions."
  />
</svelte:head>

<div class="space-y-8">
  <section
    class="overflow-hidden rounded-panel border border-lcc-line bg-lcc-paper shadow-lcc-panel"
  >
    <div
      class="relative grid gap-8 bg-[linear-gradient(105deg,#faf6ed,var(--color-lcc-paper)_48%,var(--color-lcc-paper))] p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center lg:p-10"
    >
      <div class="max-w-[60ch]">
        <p
          class="inline-flex items-center gap-1.5 rounded-full bg-lcc-blue-soft px-3 py-1 text-[11px] font-semibold text-lcc-cobalt-deep"
        >
          <Icon name="building" class="size-3.5" />
          OJT records workspace
        </p>
        <h1
          class="mt-4 text-[34px] font-bold leading-[1.06] tracking-[-0.02em] text-lcc-ink sm:text-[40px]"
        >
          Welcome to the OJT record.
        </h1>
        <p class="mt-4 text-base leading-7 text-lcc-stone">
          This workspace keeps every student, company, placement, and decision in
          one place.
        </p>
        <p class="mt-3 text-base leading-7 text-lcc-stone">
          Phase A covers accounts and academics. Later phases add placements,
          companies, and reports.
        </p>
      </div>
      <div
        class="mx-auto w-full max-w-[300px] overflow-hidden rounded-b-panel rounded-t-[999px] border-[6px] border-lcc-cobalt-soft bg-lcc-cobalt-soft lg:justify-self-end"
      >
        <img
          src="/lcc-campus.jpg"
          alt="The La Concepcion College campus facade"
          class="aspect-[4/3] w-full object-cover"
          width="455"
          height="356"
        />
      </div>
    </div>
  </section>

  <section aria-label="Workspace status">
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {#each data.cards as card (card.label)}
        {@const accent = statAccents[card.label] ?? "blue"}
        <div
          class="rounded-panel border border-lcc-line p-1 pt-0 {accentSurface[accent]}"
        >
          <div class="h-[3px] rounded-t-full {accentBar[accent]}"></div>
          <div
            class="mt-1 rounded-[10px] border border-lcc-line/40 bg-lcc-paper p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p
                  class="text-[11px] font-semibold uppercase tracking-[0.08em] {accentText[
                    accent
                  ]}"
                >
                  {card.label}
                </p>
                <p
                  class="mt-2 text-[28px] font-bold leading-none tracking-[-0.02em] text-lcc-ink"
                >
                  {card.value}
                </p>
              </div>
              <IconTile
                name={statIcons[card.label] ?? "circle-dot"}
                {accent}
                size="md"
              />
            </div>
            <p class="mt-3 text-[13px] leading-5 text-lcc-stone">
              {card.description}
            </p>
            {#if card.href}
              <a
                href={card.href}
                aria-label={`View ${card.label}`}
                class="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-lcc-cobalt-deep hover:text-lcc-cobalt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt"
              >
                View
                <Icon name="arrow-right" class="size-3.5" />
              </a>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  </section>

  <section aria-label="Quick actions" class="space-y-4">
    <SectionHeading
      title="Quick actions"
      caption="Record forms for people, academics, and decisions."
      icon="clipboard"
      accent="green"
    />
    <div class="grid gap-4 md:grid-cols-2">
      {#each quickActions as action (action.href)}
        <ActionLink
          href={action.href}
          label={action.label}
          description={action.description}
          icon={action.icon}
          accent={action.accent}
        />
      {/each}
    </div>
  </section>

  <section aria-label="Later phases" class="space-y-4">
    <SectionHeading
      title="Later phases"
      caption="These cards arrive with Phase B and Phase C. They stay visible so the plan stays clear."
      icon="clock"
      accent="amber"
    />
    <Panel padding="lg">
      <ul class="grid gap-x-10 sm:grid-cols-2">
        {#each laterCards as card (card.label)}
          <li
            class="flex items-center justify-between gap-4 border-b border-dashed border-lcc-line py-3.5 last:border-0 sm:[&:nth-last-child(2)]:border-0"
          >
            <span class="flex min-w-0 items-center gap-3 text-sm text-lcc-ink">
              <IconTile
                name={card.icon}
                accent={phaseAccent(card.phase)}
                size="sm"
              />
              <span class="truncate">{card.label}</span>
            </span>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold {accentChip[
                phaseAccent(card.phase)
              ]}"
            >
              Phase {card.phase}
            </span>
          </li>
        {/each}
      </ul>
    </Panel>
  </section>
</div>

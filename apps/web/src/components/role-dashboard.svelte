<script lang="ts">
  interface DashboardCard {
    description: string;
    label: string;
    value: string;
  }

  interface QuickAction {
    description: string;
    label: string;
    planned?: boolean;
  }

  interface Props {
    cards: DashboardCard[];
    description: string;
    eyebrow: string;
    planned: string[];
    quickActions: QuickAction[];
    scopeLabel: string;
    scopeValue: string;
    title: string;
  }

  let {
    cards,
    description,
    eyebrow,
    planned,
    quickActions,
    scopeLabel,
    scopeValue,
    title
  }: Props = $props();
</script>

<section class="overflow-hidden rounded-2xl border border-lcc-line bg-lcc-paper shadow-sm">
  <div class="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_280px] lg:items-center">
    <div>
      <p class="text-xs font-semibold uppercase tracking-[0.2em] text-lcc-cobalt">
        {eyebrow}
      </p>
      <h1 class="mt-3 text-3xl font-semibold tracking-tight text-lcc-ink sm:text-4xl">
        {title}
      </h1>
      <p class="mt-4 max-w-2xl text-sm leading-6 text-lcc-stone">
        {description}
      </p>
    </div>
    <div class="rounded-xl border border-lcc-line bg-lcc-cobalt-soft/60 p-5">
      <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-lcc-cobalt-deep">
        {scopeLabel}
      </p>
      <p class="mt-2 break-all text-sm font-semibold text-lcc-ink">{scopeValue}</p>
      <p class="mt-2 text-xs leading-5 text-lcc-stone">
        Your access is limited to this scope.
      </p>
    </div>
  </div>
</section>

<section class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  {#each cards as card}
    <article class="rounded-xl border border-lcc-line bg-lcc-paper p-5 shadow-sm">
      <p class="text-xs font-semibold uppercase tracking-[0.16em] text-lcc-stone">
        {card.label}
      </p>
      <p class="mt-3 text-2xl font-semibold tracking-tight text-lcc-ink">{card.value}</p>
      <p class="mt-2 text-sm leading-5 text-lcc-stone">{card.description}</p>
    </article>
  {/each}
</section>

<div class="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
  <section class="rounded-xl border border-lcc-line bg-lcc-paper p-6 shadow-sm">
    <p class="text-xs font-semibold uppercase tracking-[0.18em] text-lcc-cobalt">
      Quick actions
    </p>
    <h2 class="mt-1 text-lg font-semibold text-lcc-ink">Start with the work that matters.</h2>
    <div class="mt-5 grid gap-3 sm:grid-cols-2">
      {#each quickActions as action}
        <div class="rounded-lg border border-lcc-line bg-lcc-chalk/60 p-4">
          <div class="flex items-start justify-between gap-2">
            <p class="text-sm font-semibold text-lcc-ink">{action.label}</p>
            {#if action.planned}
              <span class="rounded-full bg-lcc-terracotta-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-lcc-terracotta">
                Planned
              </span>
            {/if}
          </div>
          <p class="mt-2 text-xs leading-5 text-lcc-stone">{action.description}</p>
        </div>
      {/each}
    </div>
  </section>

  <section class="rounded-xl border border-lcc-line bg-lcc-paper p-6 shadow-sm">
    <p class="text-xs font-semibold uppercase tracking-[0.18em] text-lcc-terracotta">
      Coming next
    </p>
    <h2 class="mt-1 text-lg font-semibold text-lcc-ink">The next slices for this workspace.</h2>
    <ul class="mt-5 space-y-3">
      {#each planned as item}
        <li class="flex gap-3 text-sm text-lcc-stone">
          <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lcc-terracotta"></span>
          <span>{item}</span>
        </li>
      {/each}
    </ul>
  </section>
</div>

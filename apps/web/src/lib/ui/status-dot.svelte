<script lang="ts">
  import type { Tone } from "./tone"

  let {
    label,
    tone = "closed",
    class: className = "",
  }: {
    label: string
    tone?: Tone
    class?: string
  } = $props()

  const tones: Record<Tone, string> = {
    active: "bg-lcc-moss-soft text-lcc-moss",
    closed: "bg-lcc-stone-soft text-lcc-stone",
    info: "bg-lcc-blue-soft text-lcc-cobalt-deep",
    pending: "bg-lcc-amber-soft text-lcc-amber",
    suspended: "bg-lcc-red-soft text-lcc-error",
  }
</script>

<span
  class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold {tones[
    tone
  ]} {className}"
>
  <span class="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true"></span>
  {label}
</span>

<script lang="ts">
  import type { Snippet } from "svelte"
  import Icon from "./icon.svelte"
  import type { IconName } from "./icons.ts"

  type NoticeTone = "info" | "success" | "warning" | "error"

  interface NoticeProps {
    children: Snippet
    tone?: NoticeTone
    class?: string
  }

  let {
    children,
    tone = "info",
    class: className = "",
  }: NoticeProps = $props()

  const accents: Record<NoticeTone, string> = {
    error: "border-lcc-error",
    info: "border-lcc-cobalt",
    success: "border-lcc-moss",
    warning: "border-lcc-amber",
  }

  const icons: Record<NoticeTone, IconName> = {
    error: "alert-circle",
    info: "info",
    success: "check",
    warning: "alert-triangle",
  }

  const tones: Record<NoticeTone, string> = {
    error: "text-lcc-error",
    info: "text-lcc-cobalt",
    success: "text-lcc-moss",
    warning: "text-lcc-amber",
  }
</script>

<div
  role={tone === "error" ? "alert" : "status"}
  class="rounded-r-control border-y border-r border-l-2 border-lcc-line bg-lcc-paper px-4 py-3 text-sm leading-6 text-lcc-ink {accents[
    tone
  ]} {className}"
>
  <div class="flex gap-3">
    <Icon name={icons[tone]} class="mt-0.5 size-4 shrink-0 {tones[tone]}" />
    <div class="min-w-0">{@render children()}</div>
  </div>
</div>

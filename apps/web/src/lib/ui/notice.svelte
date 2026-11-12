<script lang="ts">
  import type { Snippet } from "svelte"
  import Icon from "./icon.svelte"
  import type { IconName } from "./icons.ts"

  type NoticeTone = "info" | "success" | "warning" | "error" | "dangerous"
  type VisualTone = "info" | "success" | "warning" | "error"

  interface NoticeProps {
    children: Snippet
    tone?: NoticeTone
    title?: string
    class?: string
  }

  let {
    children,
    tone = "info",
    title,
    class: className = "",
  }: NoticeProps = $props()

  const toVisual = (value: NoticeTone): VisualTone => {
    if (value === "dangerous") {
      return "error"
    }
    return value
  }

  const visual = $derived(toVisual(tone))

  const labels: Record<VisualTone, string> = {
    error: "Error",
    info: "Info",
    success: "Success",
    warning: "Warning",
  }

  const dangerLabel = "Danger"
  const label = $derived(tone === "dangerous" ? dangerLabel : labels[visual])
  const heading = $derived(title ?? label)

  interface NoticeStyle {
    icon: IconName
    surface: string
    border: string
    tile: string
    text: string
  }

  const errorStyle: NoticeStyle = {
    border: "border-lcc-error/30",
    icon: "alert-circle",
    surface: "bg-lcc-red-soft",
    text: "text-lcc-error",
    tile: "bg-lcc-error text-white",
  }

  const infoStyle: NoticeStyle = {
    border: "border-lcc-cobalt/30",
    icon: "info",
    surface: "bg-lcc-blue-soft",
    text: "text-lcc-cobalt-deep",
    tile: "bg-lcc-cobalt text-white",
  }

  const successStyle: NoticeStyle = {
    border: "border-lcc-moss/30",
    icon: "badge-check",
    surface: "bg-lcc-moss-soft",
    text: "text-lcc-moss",
    tile: "bg-lcc-moss text-white",
  }

  const warningStyle: NoticeStyle = {
    border: "border-lcc-amber/40",
    icon: "alert-triangle",
    surface: "bg-lcc-amber-soft",
    text: "text-lcc-amber",
    tile: "bg-lcc-amber text-white",
  }

  const styles: Record<VisualTone, NoticeStyle> = {
    error: errorStyle,
    info: infoStyle,
    success: successStyle,
    warning: warningStyle,
  }

  const style = $derived(styles[visual])
</script>

<div
  role={visual === "error" ? "alert" : "status"}
  class="flex gap-3 rounded-panel border px-4 py-3 {style.surface} {style.border} {className}"
>
  <!-- Tile. -->
  <span
    class="grid size-8 shrink-0 place-items-center rounded-lg {style.tile}"
    aria-hidden="true"
  >
    <Icon name={style.icon} class="size-4" />
  </span>
  <!-- Body. -->
  <div class="min-w-0 flex-1">
    <p class="text-sm font-semibold {style.text}">{heading}</p>
    <!-- Text. -->
    <div class="mt-1 text-sm leading-6 text-lcc-ink">
      {@render children()}
    </div>
  </div>
</div>

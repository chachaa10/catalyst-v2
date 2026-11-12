<script lang="ts">
  import { Alert, AlertDescription, AlertTitle } from "$lib/components/ui/alert/index.js"

  import Icon from "./icon.svelte"

  import { noticeLabels, noticeStyles, toVisualTone } from "./models.js"
  import type { NoticeProps } from "./models.js"

  let {
    children,
    tone = "info",
    title,
    class: className = "",
  }: NoticeProps = $props()

  const visual = $derived(toVisualTone(tone))
  const style = $derived(noticeStyles[visual])
</script>

<Alert
  variant={visual === "error" ? "destructive" : "default"}
  role={visual === "error" ? "alert" : "status"}
  class="flex gap-3 px-4 py-3 {style.surface} {style.border} {className}"
>
  <span
    class="grid size-8 shrink-0 place-items-center rounded-lg {style.tile}"
    aria-hidden="true"
  >
    <Icon name={style.icon} class="size-4" />
  </span>
  <div class="min-w-0 flex-1">
    <AlertTitle class={style.text}>{title ?? noticeLabels[visual]}</AlertTitle>
    <AlertDescription class="mt-1 text-sm leading-6">
      {@render children()}
    </AlertDescription>
  </div>
</Alert>

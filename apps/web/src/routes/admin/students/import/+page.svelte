<script lang="ts">
  import Button from "#lib/ui/button.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  let fileName = $state("")

  const downloadTemplate = () => {
    const headers = [
      "studentId",
      "firstName",
      "middleName",
      "surname",
      "extensionName",
      "yearLevel",
      "program",
      "term",
      "section",
      "sectionCourse",
      "email",
    ]
    const blob = new Blob([`${headers.join(",")}\n`], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "student-import-template.csv"
    link.click()
    URL.revokeObjectURL(url)
  }
</script>

<div class="space-y-6">
  <PageHeader
    icon="upload"
    accent="blue"
    title="Import students"
    description="Upload a file. Validate rows. Confirm the import."
  />

  <Notice tone="warning">
    Import is not connected yet. The steps below show the intended flow. File
    uploads do not write student records.
  </Notice>

  <ol class="max-w-[760px] space-y-4">
    <li>
      <Panel>
        <div class="flex gap-4">
          <span
            class="flex size-8 shrink-0 items-center justify-center rounded-full bg-lcc-cobalt-soft text-sm font-semibold text-lcc-cobalt-deep"
            aria-hidden="true"
          >
            1
          </span>
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-semibold">Upload file</h2>
            <p class="mt-1 text-sm leading-6 text-lcc-stone">
              Use CSV. Download the template for the required columns. Student IDs use exactly 8 digits.
            </p>

            <div class="mt-4">
              <label for="file" class="block text-sm font-semibold text-lcc-ink">
                Data file
              </label>
              <input
                id="file"
                name="file"
                type="file"
                accept=".csv,text/csv"
                class="mt-2 block w-full rounded-control border border-lcc-line bg-lcc-paper px-3 py-2.5 text-sm text-lcc-ink file:mr-3 file:rounded-md file:border-0 file:bg-lcc-cobalt-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-lcc-cobalt-deep hover:file:bg-lcc-cobalt-soft/70"
                onchange={(event) => {
                  fileName = event.currentTarget.files?.[0]?.name ?? ""
                }}
              />
            </div>

            <div class="mt-4">
              <Button variant="secondary" size="sm" onclick={downloadTemplate}>
                Download CSV template
              </Button>
            </div>
          </div>
        </div>
      </Panel>
    </li>

    <li>
      <Panel>
        <div class="flex gap-4">
          <span
            class="flex size-8 shrink-0 items-center justify-center rounded-full bg-lcc-chalk text-sm font-semibold text-lcc-stone"
            aria-hidden="true"
          >
            2
          </span>
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-semibold">Validate rows</h2>
            {#if fileName}
              <p class="mt-1 text-sm leading-6 text-lcc-stone">
                Selected file: <span class="font-medium text-lcc-ink">{fileName}</span>.
                Row validation is not connected yet.
              </p>
            {:else}
              <p class="mt-1 text-sm leading-6 text-lcc-stone">
                No file selected. Row errors will appear here after validation.
              </p>
            {/if}
          </div>
        </div>
      </Panel>
    </li>

    <li>
      <Panel>
        <div class="flex gap-4">
          <span
            class="flex size-8 shrink-0 items-center justify-center rounded-full bg-lcc-chalk text-sm font-semibold text-lcc-stone"
            aria-hidden="true"
          >
            3
          </span>
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-semibold">Confirm import</h2>
            <p class="mt-1 text-sm leading-6 text-lcc-stone">
              Confirm after every row passes validation. Import writes are
              disabled in this preview.
            </p>
            <div class="mt-4">
              <Button type="button" disabled>Confirm import</Button>
            </div>
          </div>
        </div>
      </Panel>
    </li>
  </ol>
</div>

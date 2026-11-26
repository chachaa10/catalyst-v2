<script lang="ts">
  import { Button } from "#lib/components/ui/button/index.js";
</script>

<svelte:head>
  <title>Catalyst Internship Portal · La Concepcion College</title>
  <meta
    name="description"
    content="Sign in to the Catalyst Internship Portal at La Concepcion College. Employers can create a company account."
  />
</svelte:head>

<div
  class="mx-auto flex min-h-full w-full max-w-5xl flex-col px-4 py-6 sm:px-6 sm:py-10 lg:px-8"
>
  <header class="flex items-center">
    <a
      class="flex min-w-0 items-center gap-3 rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      href="/"
    >
      <img
        src="/catalyst-logo.png"
        alt="Catalyst OJT home"
        width="72"
        height="72"
        class="size-14 shrink-0 sm:size-16"
      />
      <span class="min-w-0">
        <span class="block text-sm font-bold tracking-[0.08em] text-foreground">
          CATALYST
        </span>
        <span class="block text-sm text-muted-foreground">
          La Concepcion College
        </span>
      </span>
    </a>
  </header>

  <div class="mt-10 flex flex-1 items-start sm:mt-14">
    <section
      class="w-full overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div class="grid lg:grid-cols-[1.15fr_0.85fr]">
        <div class="p-6 sm:p-10">
          <h1
            class="text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl"
          >
            Catalyst Internship Portal
          </h1>
          <p class="mt-4 max-w-xl text-base leading-7 text-muted-foreground">
            Sign in to continue your OJT record. Employers can create an
            account to start company setup.
          </p>

          <div class="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button class="w-full sm:w-auto" href="/login" size="lg">
              Sign in
            </Button>
            <Button
              class="w-full sm:w-auto"
              href="/login?mode=signup"
              size="lg"
              variant="outline"
            >
              Create employer account
            </Button>
          </div>

          <p
            class="mt-8 border-t border-border pt-5 text-sm leading-6 text-muted-foreground"
          >
            Students use their student number. Staff and employers use their
            email.
          </p>
        </div>

        <aside
          class="border-t border-border bg-muted/40 p-6 sm:p-10 lg:border-t-0 lg:border-l"
          aria-label="Account help"
        >
          <h2 class="text-lg font-semibold text-foreground">Need an account?</h2>
          <p class="mt-3 text-sm leading-6 text-muted-foreground">
            Students, advisers, auditors, and staff receive accounts from the
            OJT office.
          </p>
        </aside>
      </div>
    </section>
  </div>

  <footer
    class="mt-8 flex flex-col gap-3 border-t border-border pt-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
  >
    <p>Need help? Contact the OJT office.</p>
    <nav aria-label="Policies" class="flex flex-wrap gap-x-4">
      <a
        class="inline-flex min-h-11 items-center font-semibold text-primary-ink underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        href="/privacy"
      >
        Privacy and data rights
      </a>
      <a
        class="inline-flex min-h-11 items-center font-semibold text-primary-ink underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        href="/terms-and-conditions"
      >
        Terms and Conditions
      </a>
    </nav>
  </footer>
</div>

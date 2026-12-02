<script lang="ts">
  import { Button } from "#lib/components/ui/button/index.js";

  const steps = [
    { title: "Find a placement", detail: "Apply to an opening or find a company on your own." },
    { title: "Get adviser clearance", detail: "Send your initial folder before you start OJT." },
    { title: "Track your OJT", detail: "Send signed reports and check your counted hours." },
  ];
</script>

<svelte:head>
  <title>Catalyst Internship Portal · La Concepcion College</title>
  <meta
    name="description"
    content="Find an internship and track your OJT at La Concepcion College. Employers can create an account to host students."
  />
</svelte:head>

<div class="entry bg-background text-foreground">
  <header class="border-b border-border bg-card">
    <div class="frame masthead">
      <p class="wordmark">Catalyst<span>Internship Portal</span></p>
      <p class="school">La Concepcion College</p>
    </div>
  </header>

  <main id="main-content">
    <div class="frame hero">
      <section class="intro" aria-labelledby="entry-heading">
        <h1 id="entry-heading">
          <span>Find an internship.</span>
          <span>Host a student.</span>
        </h1>
        <p class="lead">
          Catalyst connects La Concepcion College students with employers. Use one portal to find a
          placement, manage applications, and track on-the-job training (OJT).
        </p>
        <div class="actions">
          <Button href="/login" size="lg" class="hover:bg-primary-hover">
            Sign in
          </Button>
          <Button href="/login?mode=signup" size="lg" variant="outline">
            Create employer account
          </Button>
        </div>
      </section>

      <section class="guide bg-primary text-primary-foreground" aria-labelledby="guide-heading">
        <h2 id="guide-heading">How student OJT works</h2>
        <ol class="steps" role="list">
          {#each steps as step, index (step.title)}
            <li>
              <span class="step-number" aria-hidden="true">0{index + 1}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
              </div>
            </li>
          {/each}
        </ol>
      </section>
    </div>

    <div class="frame paths">
      <section aria-labelledby="students-heading" class="rounded-xl border border-border bg-card p-5 text-card-foreground">
        <h2 id="students-heading">For students</h2>
        <p>Sign in with your student number. The OJT office provides your account.</p>
      </section>
      <section aria-labelledby="employers-heading" class="rounded-xl border border-border bg-card p-5 text-card-foreground">
        <h2 id="employers-heading">For employers</h2>
        <p>Set up your company for review. After approval, you can post openings, review applications, and make offers.</p>
      </section>
    </div>
  </main>

  <footer class="border-t border-border bg-card">
    <div class="frame footer-content">
      <p>Need an account or help? Contact the OJT office. Staff and employers sign in with email.</p>
      <nav aria-label="Policies" class="policies">
        <a href="/privacy">Privacy Notice</a>
        <a href="/terms-and-conditions">Terms and Conditions</a>
      </nav>
    </div>
  </footer>
</div>

<style>
  .entry {
    --page-gutter: clamp(1rem, 5vw, 4rem);
    display: flex;
    min-block-size: 100svh;
    flex-direction: column;
  }

  .entry main {
    flex: 1;
  }

  .frame {
    inline-size: min(100% - 2 * var(--page-gutter), 76rem);
    margin-inline: auto;
  }

  .masthead,
  .footer-content {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1.5rem;
    padding-block: 1rem;
  }

  .wordmark {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.125rem 0.75rem;
    color: var(--primary-ink);
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: -0.03em;
  }

  .wordmark span,
  .school {
    color: var(--foreground);
    font-size: 1rem;
    font-weight: 600;
    letter-spacing: normal;
  }

  .hero {
    display: grid;
    gap: clamp(2rem, 5vw, 5rem);
    align-items: center;
    padding-block: clamp(2.5rem, 6vw, 5.5rem);
  }

  h1 {
    font-size: clamp(2.375rem, 5.6vw, 5.5rem);
    font-weight: 800;
    line-height: 1.02;
    letter-spacing: -0.04em;
  }

  h1 span {
    display: block;
  }

  h1 span + span {
    margin-block-start: 0.1em;
    color: var(--primary-ink);
  }

  .lead {
    max-inline-size: 49ch;
    margin-block-start: 1.5rem;
    color: var(--muted-foreground);
    font-size: clamp(1rem, 1.6vw, 1.25rem);
    line-height: 1.6;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-block-start: 1.75rem;
  }

  .guide {
    min-inline-size: 0;
    padding: clamp(1.25rem, 3vw, 2.5rem);
    border-radius: var(--radius-panel);
  }

  .guide h2 {
    font-size: clamp(1.5rem, 2.2vw, 2.25rem);
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.025em;
  }

  .steps {
    margin-block-start: 1.375rem;
  }

  .steps li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.75rem;
    padding-block: 0.875rem;
    border-block-start: 1px solid color-mix(in srgb, currentColor 38%, transparent);
  }

  .steps li:last-child {
    padding-block-end: 0;
  }

  .step-number,
  .steps h3 {
    font-weight: 700;
    font-size: 1rem;
  }

  .step-number {
    font-variant-numeric: tabular-nums;
  }

  .steps p {
    margin-block-start: 0.125rem;
    line-height: 1.6;
  }

  .paths {
    display: grid;
    gap: 1.25rem clamp(2rem, 5vw, 5rem);
    padding-block-end: clamp(2.5rem, 5vw, 4rem);
  }

  .paths h2 {
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: -0.025em;
  }

  .paths p,
  .footer-content p {
    max-inline-size: 56ch;
    color: var(--muted-foreground);
    line-height: 1.6;
  }

  .paths p {
    margin-block-start: 0.375rem;
  }

  .policies {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
  }

  .policies a {
    display: inline-flex;
    min-block-size: 2.75rem;
    align-items: center;
    color: var(--primary-ink);
    font-weight: 600;
    text-underline-offset: 0.2em;
    text-decoration: underline;
  }

  .policies a:focus-visible {
    border-radius: var(--radius);
    outline: 2px solid var(--ring);
    outline-offset: 3px;
  }

  @media (min-width: 42rem) {
    .paths {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (min-width: 60rem) {
    .hero {
      grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
    }
  }
</style>

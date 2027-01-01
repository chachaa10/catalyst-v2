<script lang="ts">
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import CallIcon from "@hugeicons/core-free-icons/CallIcon";
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import Facebook01Icon from "@hugeicons/core-free-icons/Facebook01Icon";
	import Globe02Icon from "@hugeicons/core-free-icons/Globe02Icon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import Location01Icon from "@hugeicons/core-free-icons/Location01Icon";
	import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { resolve } from "$app/paths";

	import { Button } from "#lib/components/ui/button/index.js";
	import { toAppPath } from "#lib/navigation/app-path.js";

	import AscentArt from "./ascent-art.svelte";

	import "./landing.css";

	interface Props {
		year: number;
	}

	let { year }: Props = $props();

	const homeHref = resolve(toAppPath("/"));
	const loginHref = resolve(toAppPath("/login"));
	const signupHref = resolve(toAppPath("/sign-up/company-representative"));
	const privacyHref = resolve(toAppPath("/privacy"));
	const termsHref = resolve(toAppPath("/terms-and-conditions"));

	const studentSteps = [
		{
			title: "Activate and sign in",
			body: "Use the activation link issued by La Concepcion College to set your password.",
		},
		{
			title: "Compare verified internships",
			body: "See fit reasons, schedule, allowance, location, and requirements for each posting.",
		},
		{
			title: "Apply with the right documents",
			body: "Submit your resume and requirements. The school rechecks eligibility at submission.",
		},
		{
			title: "Follow the OJT through completion",
			body: "Track placement, time records, weekly reports, and adviser approvals in one place.",
		},
	] as const;

	const companySteps = [
		{
			title: "Create a representative account",
			body: "Register with your work email and company details.",
		},
		{
			title: "Get verified by the school",
			body: "The school reviews your company registration before postings go live.",
		},
		{
			title: "Post internships for review",
			body: "Each posting is checked against school rules before students see it.",
		},
		{
			title: "Track applicants to placement",
			body: "Review applicants, record interviews and offers, and confirm placement.",
		},
	] as const;

	const recordItems = [
		{
			title: "Verified companies",
			body: "Company accounts are reviewed by the school before postings publish.",
		},
		{
			title: "Eligibility checks",
			body: "The school rechecks eligibility when a student submits an application.",
		},
		{
			title: "Requirements and documents",
			body: "Required files, versions, and approvals stay attached to the placement.",
		},
		{
			title: "Time records and weekly reports",
			body: "Attendance, calculated hours, and signed weekly reports use the same entries.",
		},
		{
			title: "Placement and MOA",
			body: "Placement details, adviser assignment, and official start dates stay visible.",
		},
		{
			title: "Completion records",
			body: "Adviser-approved completion keeps company, hours, and approved requirements together.",
		},
	] as const;
</script>

<svelte:head>
	<title>Catalyst · La Concepcion College Internship and OJT Portal</title>
	<meta
		name="description"
		content="Catalyst is La Concepcion College's internship and OJT portal. Students find verified internships and companies post reviewed openings."
	/>
</svelte:head>

<div class="landing">
	<a class="landing-skip" href="#landing-content">Skip to content</a>

	<main id="landing-content">
	<section class="landing-hero" aria-labelledby="landing-hero-title">
		<div class="landing-art" aria-hidden="true">
			<AscentArt />
		</div>

		<header class="landing-topbar">
			<a class="landing-brand" href={homeHref}>
				<span class="landing-brand-chip">
					<img src="/catalyst-logo.png" alt="" width="34" height="34" />
				</span>
				<span>
					<span class="landing-brand-name">Catalyst</span>
					<span class="landing-brand-sub">La Concepcion College</span>
				</span>
			</a>

			<nav class="landing-nav" aria-label="Page sections">
				<a href="#students">Students</a>
				<a href="#companies">Companies</a>
				<a href="#how-it-works">How it works</a>
			</nav>

			<div class="landing-top-actions">
				<a class="landing-top-signin" href={loginHref}>Sign in</a>
				<Button
					href="/sign-up/company-representative"
					variant="ghost"
					class="landing-btn landing-btn-gold landing-btn-sm landing-top-company"
				>
					Create company account
				</Button>
			</div>
		</header>

		<div class="landing-hero-body">
			<h1 id="landing-hero-title" class="landing-h1">
				From posting<br />to <em>placement.</em>
			</h1>
			<p class="landing-lead">
				Catalyst is La Concepcion College's own OJT portal. Verified companies post openings.
				Students see why a role fits. The school rechecks eligibility before every application.
			</p>
			<div class="landing-ctas">
				<Button
					href="/login"
					variant="ghost"
					class="landing-btn landing-btn-gold landing-btn-lg"
				>
					Sign in to explore OJT
					<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
				</Button>
				<Button
					href="/sign-up/company-representative"
					variant="ghost"
					class="landing-btn landing-btn-outline landing-btn-lg"
				>
					Create company account
				</Button>
			</div>
			<p class="landing-note">
				Students use the activation link issued by La Concepcion College.
			</p>
		</div>

		<div class="landing-cards">
			<article class="landing-card landing-card-1">
				<p class="landing-step">Step 1 · Company</p>
				<h2 class="landing-card-title">Post the opening</h2>
				<div class="landing-job">
					<b>Junior Data Analyst Intern</b>
					Primera Digital Solutions Inc. · Bocaue<br />₱2,000/month · Closes Mar 14
				</div>
				<span class="landing-badge gold">Sample posting</span>
			</article>
			<article class="landing-card landing-card-2">
				<p class="landing-step">Step 2 · School</p>
				<h2 class="landing-card-title">Review before publishing</h2>
				<p>
					Company registration verified. Posting checked against school rules. Eligibility
					noted before applications open.
				</p>
				<span class="landing-badge">BSIS · 4th year</span>
				<span class="landing-badge">Company verified</span>
			</article>
			<article class="landing-card landing-card-3">
				<p class="landing-step">Step 3 · Student</p>
				<h2 class="landing-card-title">Log the OJT</h2>
				<p>
					Requirements, time records, weekly reports, and approval history stay with the
					placement through completion.
				</p>
				<span class="landing-badge">160 required hours</span>
			</article>
		</div>

		<footer class="landing-proof">
			<p>
				Verified companies · School-reviewed postings · Eligibility rechecked at submission ·
				OJT records kept together
			</p>
			<nav aria-label="Legal">
				<a href={privacyHref}>Privacy</a>
				<a href={termsHref}>Terms</a>
			</nav>
		</footer>
	</section>

		<section class="landing-tracks" id="how-it-works" aria-labelledby="landing-tracks-title">
			<div class="landing-section-inner">
				<div class="landing-section-head">
					<h2 id="landing-tracks-title">Two tracks. One school record.</h2>
					<p>
						Students discover verified OJT. Companies post reviewed openings. La Concepcion
						College keeps the checks and records in the middle.
					</p>
				</div>

				<div class="landing-track-grid">
					<article
						class="landing-track landing-track-student"
						id="students"
						aria-labelledby="landing-students-title"
					>
						<div class="landing-track-head">
							<span class="landing-track-icon">
								<HugeiconsIcon icon={GraduationCapIcon} class="size-5" aria-hidden="true" />
							</span>
							<h3 id="landing-students-title">For students</h3>
						</div>
						<ol class="landing-track-steps">
							{#each studentSteps as step, index (step.title)}
								<li>
									<span class="landing-step-num">{index + 1}</span>
									<div>
										<h4>{step.title}</h4>
										<p>{step.body}</p>
									</div>
								</li>
							{/each}
						</ol>
						<div class="landing-track-foot">
							<Button
								href="/login"
								variant="ghost"
								class="landing-btn landing-btn-gold"
							>
								Sign in to Catalyst
								<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
							</Button>
							<p class="landing-track-note">
								Use the activation link issued by La Concepcion College.
							</p>
						</div>
					</article>

					<article
						class="landing-track landing-track-company"
						id="companies"
						aria-labelledby="landing-companies-title"
					>
						<div class="landing-track-head">
							<span class="landing-track-icon">
								<HugeiconsIcon icon={Briefcase01Icon} class="size-5" aria-hidden="true" />
							</span>
							<h3 id="landing-companies-title">For companies</h3>
						</div>
						<ol class="landing-track-steps">
							{#each companySteps as step, index (step.title)}
								<li>
									<span class="landing-step-num">{index + 1}</span>
									<div>
										<h4>{step.title}</h4>
										<p>{step.body}</p>
									</div>
								</li>
							{/each}
						</ol>
						<div class="landing-track-foot">
							<Button
								href="/sign-up/company-representative"
								variant="ghost"
								class="landing-btn landing-btn-gold"
							>
								Create company account
							</Button>
							<p class="landing-track-note">
								Already registered? <a href={loginHref}>Sign in</a>
							</p>
						</div>
					</article>
				</div>
			</div>
		</section>

		<section class="landing-record" aria-labelledby="landing-record-title">
			<div class="landing-record-panel">
				<div class="landing-record-copy">
					<h2 id="landing-record-title">
						Every requirement, hour, and approval stays on one record.
					</h2>
					<p>
						Catalyst joins school eligibility, documents, applications, and placement records
						in one system.
					</p>
					<p class="landing-record-mark"><span></span> One school-owned workflow</p>
				</div>
				<ul class="landing-record-list">
					{#each recordItems as item (item.title)}
						<li>
							<span class="landing-record-icon">
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									class="size-3.5"
									aria-hidden="true"
								/>
							</span>
							<div class="landing-record-text">
								<b>{item.title}</b>
								<span>{item.body}</span>
							</div>
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<section class="landing-close" aria-labelledby="landing-close-title">
			<svg
				class="landing-close-art"
				viewBox="0 0 640 260"
				preserveAspectRatio="xMaxYMax slice"
				aria-hidden="true"
				focusable="false"
			>
				<path d="M40 260V228H120V196H200V164H280V132H360V100H440V68H520V36H600V4H640" fill="none" stroke="#74a4c5" stroke-opacity=".28" stroke-width="1.5" />
				<path d="M0 220C120 220 200 170 280 164S430 100 520 68S600 36 640 10" fill="none" stroke="#74a4c5" stroke-opacity=".22" stroke-width="1.5" />
				<path d="M120 260V228H200V196H280V164H360V132H440V100H520V68H600V36H640" fill="none" stroke="#74a4c5" stroke-opacity=".16" stroke-width="1.4" stroke-dasharray="3 9" />
				<path d="M584 44Q588 64 608 68Q588 72 584 92Q580 72 560 68Q580 64 584 44Z" fill="#f4bd62" opacity=".8" />
				<circle cx="474" cy="112" r="3" fill="#f4bd62" opacity=".65" />
			</svg>
			<div class="landing-close-inner">
				<div>
					<h2 id="landing-close-title">Ready for the next step?</h2>
					<p>
						Sign in to explore verified OJT, or register your company to post internships
						for school review.
					</p>
				</div>
				<div class="landing-ctas">
					<Button
						href="/login"
						variant="ghost"
						class="landing-btn landing-btn-gold landing-btn-lg"
					>
						Sign in to explore OJT
						<HugeiconsIcon icon={ArrowRight01Icon} class="size-4" aria-hidden="true" />
					</Button>
					<Button
						href="/sign-up/company-representative"
						variant="ghost"
						class="landing-btn landing-btn-outline landing-btn-lg"
					>
						Create company account
					</Button>
				</div>
			</div>
		</section>
	</main>

	<footer class="landing-footer">
		<svg
			class="landing-footer-art"
			viewBox="0 0 640 180"
			preserveAspectRatio="xMaxYMax slice"
			aria-hidden="true"
			focusable="false"
		>
			<path d="M0 180V150H80V120H160V90H240V60H320V30H400V0H640" fill="none" stroke="#74a4c5" stroke-opacity=".14" stroke-width="1.4" />
			<path d="M200 180V150H280V120H360V90H440V60H520V30H600V0H640" fill="none" stroke="#f4bd62" stroke-opacity=".12" stroke-width="1.4" stroke-dasharray="3 9" />
			<path d="M574 20Q578 38 596 42Q578 46 574 64Q570 46 552 42Q570 38 574 20Z" fill="#f4bd62" opacity=".5" />
		</svg>
		<div class="landing-footer-inner">
			<div class="landing-footer-grid">
				<div class="landing-footer-about">
					<a class="landing-brand" href={homeHref}>
						<span class="landing-brand-chip">
							<img src="/catalyst-logo.png" alt="" width="28" height="28" />
						</span>
						<span>
							<span class="landing-brand-name">Catalyst</span>
							<span class="landing-brand-sub">La Concepcion College</span>
						</span>
					</a>
					<p class="landing-footer-blurb">
						One school-owned internship and OJT portal for La Concepcion College students
						and partner companies.
					</p>
				</div>

				<nav class="landing-footer-col" aria-labelledby="landing-footer-portal">
					<h2 class="landing-footer-heading" id="landing-footer-portal">Portal</h2>
					<ul class="landing-footer-links">
						<li><a href="#students">Students</a></li>
						<li><a href="#companies">Companies</a></li>
						<li><a href="#how-it-works">How it works</a></li>
						<li><a href={loginHref}>Sign in</a></li>
						<li><a href={signupHref}>Create company account</a></li>
					</ul>
				</nav>

				<div class="landing-footer-col landing-footer-college">
					<h2 class="landing-footer-heading" id="landing-footer-contact">
						La Concepcion College
					</h2>
					<ul class="landing-footer-contact" aria-labelledby="landing-footer-contact">
						<li>
							<a
								href="https://www.facebook.com/laconcepcioncollege"
								target="_blank"
								rel="noopener noreferrer"
								aria-label="La Concepcion College on Facebook (opens in a new tab)"
							>
								<span class="landing-footer-icon">
									<HugeiconsIcon icon={Facebook01Icon} class="size-4" aria-hidden="true" />
								</span>
								<span class="landing-footer-contact-text">
									<small>Facebook</small>
									<b>laconcepcioncollege</b>
								</span>
							</a>
						</li>
						<li>
							<a
								href="https://laconcepcioncollege.com/"
								target="_blank"
								rel="noopener noreferrer"
								aria-label="La Concepcion College website (opens in a new tab)"
							>
								<span class="landing-footer-icon">
									<HugeiconsIcon icon={Globe02Icon} class="size-4" aria-hidden="true" />
								</span>
								<span class="landing-footer-contact-text">
									<small>Website</small>
									<b>laconcepcioncollege.com</b>
								</span>
							</a>
						</li>
						<li>
							<a
								href="https://www.google.com/maps/place/La+Concepcion+College/@14.8128981,121.0689948,17z/data=!3m1!4b1!4m6!3m5!1s0x3397af7b0e4eb573:0x356fe9af36707c30!8m2!3d14.8128981!4d121.0715697!16s%2Fg%2F1tf5b8md?entry=ttu&g_ep=EgoyMDI2MDEyNy4wIKXMDSoASAFQAw%3D%3D"
								target="_blank"
								rel="noopener noreferrer"
								aria-label="La Concepcion College location on Google Maps (opens in a new tab)"
							>
								<span class="landing-footer-icon">
									<HugeiconsIcon icon={Location01Icon} class="size-4" aria-hidden="true" />
								</span>
								<span class="landing-footer-contact-text">
									<small>Location</small>
									<b>City of San Jose Del Monte, Bulacan, 3023, Philippines</b>
								</span>
							</a>
						</li>
						<li>
							<a href="tel:+63447690686">
								<span class="landing-footer-icon">
									<HugeiconsIcon icon={CallIcon} class="size-4" aria-hidden="true" />
								</span>
								<span class="landing-footer-contact-text">
									<small>Phone</small>
									<b>(044) 769 0686</b>
								</span>
							</a>
						</li>
						<li>
							<a href="mailto:admin@laconcepcioncollege.com">
								<span class="landing-footer-icon">
									<HugeiconsIcon icon={Mail01Icon} class="size-4" aria-hidden="true" />
								</span>
								<span class="landing-footer-contact-text">
									<small>Email</small>
									<b>admin@laconcepcioncollege.com</b>
								</span>
							</a>
						</li>
					</ul>
				</div>
			</div>

			<div class="landing-footer-bottom">
				<p>© {year} La Concepcion College. All rights reserved.</p>
				<nav aria-label="Legal">
					<a href={privacyHref}>Privacy</a>
					<a href={termsHref}>Terms</a>
				</nav>
			</div>
		</div>
	</footer>
</div>

<script lang="ts">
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
	const privacyHref = resolve(toAppPath("/privacy"));
	const termsHref = resolve(toAppPath("/terms-and-conditions"));

	const studentSteps = [
		{
			title: "Activate your account",
			body: "Open the activation link from La Concepcion College and set your password.",
		},
		{
			title: "Browse verified internships",
			body: "Each posting lists the schedule, allowance, location, requirements, and why it matches your program.",
		},
		{
			title: "Apply with your documents",
			body: "Send your resume and required files. The college checks your eligibility again when you submit.",
		},
		{
			title: "Track the placement to completion",
			body: "Follow your hours, weekly reports, and adviser approvals until the OJT is complete.",
		},
	] as const;

	const companySteps = [
		{
			title: "Register your company",
			body: "Create a representative account with your work email and company details.",
		},
		{
			title: "Wait for school verification",
			body: "La Concepcion College reviews the company before any posting goes live.",
		},
		{
			title: "Submit openings for review",
			body: "Every posting is checked against school rules before students can see it.",
		},
		{
			title: "Take applicants through placement",
			body: "Review applications, record interviews and offers, then confirm the placement.",
		},
	] as const;

	const recordItems = [
		{
			title: "Verified companies",
			body: "The college reviews each company before its postings go live.",
		},
		{
			title: "Eligibility checks",
			body: "The college checks eligibility again whenever a student applies.",
		},
		{
			title: "Requirements and documents",
			body: "Required files, versions, and approvals stay attached to the placement.",
		},
		{
			title: "Time records and weekly reports",
			body: "Attendance, calculated hours, and signed weekly reports come from the same entries.",
		},
		{
			title: "Placement and MOA",
			body: "Students and advisers can see placement details, adviser assignment, and the official start date.",
		},
		{
			title: "Completion records",
			body: "Adviser approval keeps the company, hours, and approved requirements together at completion.",
		},
	] as const;
</script>

<svelte:head>
	<title>Catalyst · La Concepcion College Internship and OJT Portal</title>
	<meta
		name="description"
		content="Catalyst is La Concepcion College's internship and OJT portal. Students find verified openings and track their OJT records. Companies post openings for school review."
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
			</div>
		</header>

		<div class="landing-hero-body">
			<h1 id="landing-hero-title" class="landing-h1">
				School-verified<br /><em>internships.</em>
			</h1>
			<p class="landing-lead">
				Catalyst is La Concepcion College's own internship and OJT portal. Students search
				verified openings, apply, and record hours and reports through completion. Companies
				post openings for the college to review.
			</p>
			<div class="landing-ctas">
				<Button
					href="/login"
					variant="ghost"
					class="landing-btn landing-btn-gold landing-btn-lg"
				>
					Sign in to Catalyst
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="24"
						height="24"
						viewBox="0 0 24 24"
						fill="none"
						color="currentColor"
						class="size-4"
						aria-hidden="true"
					>
						<path d="M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
					</svg>
				</Button>
				<Button
					href="/sign-up/company-representative"
					variant="ghost"
					class="landing-btn landing-btn-outline landing-btn-lg"
				>
					Create a company account
				</Button>
			</div>
			<p class="landing-note">
				Students sign in with the activation link from La Concepcion College.
			</p>
		</div>

		<div class="landing-cards">
			<article class="landing-card landing-card-1">
				<p class="landing-step">Step 1 · Company</p>
				<h2 class="landing-card-title">Post an internship</h2>
				<div class="landing-job">
					<b>Junior Data Analyst Intern</b>
					Primera Digital Solutions Inc. · Bocaue<br />₱2,000/month · Closes Mar 14
				</div>
				<span class="landing-badge gold">Sample posting</span>
			</article>
			<article class="landing-card landing-card-2">
				<p class="landing-step">Step 2 · School</p>
				<h2 class="landing-card-title">Review the company and posting</h2>
				<p>
					The college verifies the company and reviews the posting against OJT rules and
					program requirements.
				</p>
				<span class="landing-badge">BSIS · 4th year</span>
				<span class="landing-badge">Company verified</span>
			</article>
			<article class="landing-card landing-card-3">
				<p class="landing-step">Step 3 · Student</p>
				<h2 class="landing-card-title">Record the OJT</h2>
				<p>
					Requirements, hours, weekly reports, and approvals stay with the placement through
					completion.
				</p>
				<span class="landing-badge">160 required hours</span>
			</article>
		</div>

		<footer class="landing-proof">
			<p>
				Companies verified · Postings reviewed · Eligibility checked on every application ·
				OJT records kept through completion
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
					<h2 id="landing-tracks-title">How students and companies use Catalyst</h2>
					<p>
						Companies post internships for the college to review. Students apply and record
						their OJT hours and reports. The college keeps the checks and the records.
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
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									color="currentColor"
									class="size-5"
									aria-hidden="true"
								>
									<path d="M9.54155 4.65208L6.98306 5.92425C3.66102 7.57609 2 8.40201 2 9.75C2 11.098 3.66102 11.9239 6.98306 13.5757L9.54155 14.8479C10.751 15.4493 11.3557 15.75 12 15.75C12.6443 15.75 13.249 15.4493 14.4584 14.8479L17.0169 13.5757C20.339 11.9239 22 11.098 22 9.75C22 8.40201 20.339 7.57609 17.0169 5.92425L14.4584 4.65208C13.249 4.05069 12.6443 3.75 12 3.75C11.3557 3.75 10.751 4.05069 9.54155 4.65208Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									<path d="M6 13.25V17.057C6 17.1486 6 17.1944 6.00176 17.2369C6.03098 17.9434 6.42116 18.5835 7.03141 18.926C7.06808 18.9466 7.10848 18.967 7.18928 19.008C7.51967 19.1755 7.68487 19.2592 7.84453 19.3332C10.4837 20.5556 13.5163 20.5556 16.1555 19.3332C16.3151 19.2592 16.4803 19.1755 16.8107 19.008C16.8915 18.967 16.9319 18.9466 16.9686 18.926C17.5788 18.5835 17.969 17.9434 17.9982 17.2369C18 17.1944 18 17.1486 18 17.057V13.25" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									<path d="M22 9.75V16.2506" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
								</svg>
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
							<p class="landing-track-note">
								You need an activation link from La Concepcion College before you can sign
								in.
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
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									color="currentColor"
									class="size-5"
									aria-hidden="true"
								>
									<path d="M2.00127 8.5L1.99911 13.997C1.99782 17.2979 1.99717 18.9484 3.02235 19.974C4.04754 20.9996 5.69801 20.9996 8.99895 20.9997L15 20.9998C18.2994 20.9999 19.949 21 20.9741 19.9751C21.9992 18.9502 21.9996 17.3005 22.0002 14.0012L22.0013 8.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									<path d="M8.49857 6.5C8.49857 5.09554 8.49857 4.39331 8.83563 3.88886C8.98154 3.67048 9.16904 3.48298 9.38743 3.33706C9.89187 3 10.5941 3 11.9986 3C13.403 3 14.1053 3 14.6097 3.33706C14.8281 3.48298 15.0156 3.67048 15.1615 3.88886C15.4986 4.39331 15.4986 5.09554 15.4986 6.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									<path d="M3.99885 6.5L19.998 6.50016C21.1024 6.50023 21.998 7.39582 21.9981 8.5003C21.998 10.7093 20.2068 12.5005 17.9978 12.5006H5.99901C3.79005 12.5004 1.99876 10.7091 1.99866 8.50013C1.99876 7.39568 2.8944 6.50007 3.99885 6.5Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									<path d="M9.99857 12.5V13.5C9.99857 13.965 9.99857 14.1975 10.0497 14.3882C10.1884 14.9059 10.5927 15.3102 11.1103 15.4489C11.3011 15.5 11.5336 15.5 11.9986 15.5C12.4636 15.5 12.696 15.5 12.8868 15.4489C13.4044 15.3102 13.8088 14.9059 13.9475 14.3882C13.9986 14.1975 13.9986 13.965 13.9986 13.5V12.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
								</svg>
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
							<p class="landing-track-note">
								Company accounts need a work email and school verification.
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
						One record follows each placement from application to completion.
					</h2>
					<p>
						Eligibility, documents, applications, hours, and approvals all stay connected to
						the placement.
					</p>
					<p class="landing-record-mark"><span></span> Run by La Concepcion College</p>
				</div>
				<ul class="landing-record-list">
					{#each recordItems as item (item.title)}
						<li>
							<span class="landing-record-icon">
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									color="currentColor"
									class="size-3.5"
									aria-hidden="true"
								>
									<path d="M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z" stroke="currentColor" stroke-width="1.5" />
									<path d="M8 12.5L10.5 15L16 9" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
								</svg>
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
						La Concepcion College's internship and OJT portal for students and partner
						companies.
					</p>
				</div>

				<nav class="landing-footer-col" aria-labelledby="landing-footer-portal">
					<h2 class="landing-footer-heading" id="landing-footer-portal">On this page</h2>
					<ul class="landing-footer-links">
						<li><a href="#students">Students</a></li>
						<li><a href="#companies">Companies</a></li>
						<li><a href="#how-it-works">How it works</a></li>
					</ul>
				</nav>

				<div class="landing-footer-col landing-footer-college">
					<h2 class="landing-footer-heading" id="landing-footer-contact">Contact</h2>
					<ul class="landing-footer-contact" aria-labelledby="landing-footer-contact">
						<li>
							<a
								href="https://www.facebook.com/laconcepcioncollege"
								target="_blank"
								rel="noopener noreferrer"
								aria-label="La Concepcion College on Facebook (opens in a new tab)"
							>
								<span class="landing-footer-icon">
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										color="currentColor"
										class="size-4"
										aria-hidden="true"
									>
										<path d="M2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C21.5 5.28249 21.5 7.52166 21.5 12C21.5 16.4783 21.5 18.7175 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12Z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5" />
										<path d="M16.9265 8.02637H13.9816C12.9378 8.02637 12.0894 8.86847 12.0817 9.91229L11.9964 21.4268M10.082 14.0017H14.8847" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									</svg>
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
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										color="currentColor"
										class="size-4"
										aria-hidden="true"
									>
										<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="1.5" />
										<path d="M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5" />
										<path d="M21 15H3" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
										<path d="M21 9H3" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									</svg>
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
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										color="currentColor"
										class="size-4"
										aria-hidden="true"
									>
										<path d="M13.6177 21.367C13.1841 21.773 12.6044 22 12.0011 22C11.3978 22 10.8182 21.773 10.3845 21.367C6.41302 17.626 1.09076 13.4469 3.68627 7.37966C5.08963 4.09916 8.45834 2 12.0011 2C15.5439 2 18.9126 4.09916 20.316 7.37966C22.9082 13.4393 17.599 17.6389 13.6177 21.367Z" stroke="currentColor" stroke-width="1.5" />
										<path d="M15.5 11C15.5 12.933 13.933 14.5 12 14.5C10.067 14.5 8.5 12.933 8.5 11C8.5 9.067 10.067 7.5 12 7.5C13.933 7.5 15.5 9.067 15.5 11Z" stroke="currentColor" stroke-width="1.5" />
									</svg>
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
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										color="currentColor"
										class="size-4"
										aria-hidden="true"
									>
										<path d="M4.68608 11.8562L8.27241 8.91997C9.09363 8.24762 9.50425 7.91144 9.62686 7.43546C9.74948 6.95947 9.55244 6.46656 9.15837 5.48073L9.08964 5.30881C8.56427 3.99453 8.30159 3.33739 7.73035 3.09241C7.15911 2.84743 6.50239 3.11029 5.18896 3.636L4.23135 4.0193C3.61206 4.26718 3.30241 4.39112 3.12904 4.67831C2.95567 4.96549 2.98711 5.26856 3.05001 5.8747C3.24604 7.76391 3.81427 10.0987 4.68608 11.8562ZM4.68608 11.8562C6.28944 15.0883 8.91961 17.7202 12.1496 19.3246M12.1496 19.3246L15.0839 15.7359C15.7558 14.9141 16.0918 14.5033 16.5674 14.3806C17.0431 14.2579 17.5357 14.455 18.5209 14.8494L18.6927 14.9181C20.0061 15.4438 20.6628 15.7067 20.9076 16.2783C21.1525 16.8499 20.8898 17.5071 20.3644 18.8214L19.9814 19.7796C19.7356 20.3944 19.6127 20.7018 19.3199 20.8753C19.0271 21.0487 18.7278 21.0123 18.1292 20.9393C16.3678 20.7246 13.8433 20.1658 12.1496 19.3246Z" stroke="currentColor" stroke-width="1.5" />
									</svg>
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
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										color="currentColor"
										class="size-4"
										aria-hidden="true"
									>
										<path d="M21.5 7.99976L14.0518 11.5596C12.747 12.1468 11.253 12.1468 9.94818 11.5596L2.5 7.99976" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
										<path d="M9 4H15C18.2998 4 19.9497 4 20.9749 5.02513C22 6.05025 22 7.70017 22 11V13C22 16.2998 22 17.9497 20.9749 18.9749C19.9497 20 18.2998 20 15 20H9C5.70017 20 4.05025 20 3.02513 18.9749C2 17.9497 2 16.2998 2 13V11C2 7.70017 2 6.05025 3.02513 5.02513C4.05025 4 5.70017 4 9 4Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
									</svg>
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

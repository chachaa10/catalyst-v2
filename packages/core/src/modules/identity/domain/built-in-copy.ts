export interface TermsSection {
  readonly id: string;
  readonly title: string;
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly string[];
  readonly note?: string;
  readonly noteLabel?: string;
}

export const builtInVersion = "built-in";

export const builtInUpdated = "Unpublished";

export interface BuiltInCopy {
  readonly title: string;
  readonly summary: string;
  readonly sections: readonly TermsSection[];
}

export const builtInTerms: BuiltInCopy = {
  title: "Terms and Conditions",
  summary:
    "Preliminary draft for capstone presentation and user testing. These Terms set the rules for using Catalyst, a job and internship portal for La Concepcion College. Catalyst is a prototype and not an official College service.",
  sections: [
    {
      id: "what-catalyst-is",
      title: "What Catalyst is",
      paragraphs: [
        "Catalyst is a job and internship portal built for La Concepcion College as a capstone prototype for academic presentation and limited user testing. It is not officially deployed, and these Terms are a draft that does not represent final school policy.",
        "By registering or using Catalyst, you agree to these Terms and the Privacy Notice. If you do not agree, do not use the portal.",
      ],
    },
    {
      id: "your-role",
      title: "Your role",
      paragraphs: [
        "Catalyst has five user roles. Your role controls what you can see and do in the portal.",
      ],
      bullets: [
        "Student: finds and applies for internships, submits requirements, and records internship progress.",
        "Company Representative: manages company details, posts openings, and reviews applicants for the company.",
        "OJT Adviser: guides assigned students and reviews their internship records.",
        "Company Auditor: checks company and representative details submitted for verification.",
        "Administrator: manages user accounts and system settings for the prototype.",
      ],
    },
    {
      id: "your-account",
      title: "Your account",
      paragraphs: [
        "Enter true, complete, and current details when you register. Update them when they change.",
        "Keep your sign-in details private and do not let another person use your account. You are responsible for activity under your account.",
        "Report suspected unauthorized use to the OJT office or project team right away.",
        "You may ask to correct, update, or close your account. Some records may still be kept when law or school rules require them.",
        "The project team or school staff may limit, suspend, or close an account to protect users, address misuse, or manage the prototype. They will give a reason where possible.",
      ],
    },
    {
      id: "using-catalyst-properly",
      title: "Using Catalyst properly",
      paragraphs: [
        "Use Catalyst only for job and internship activities connected to the College. Do not:",
      ],
      bullets: [
        "Open an account, page, file, or record that is outside your role or not yours.",
        "Enter false, misleading, or stolen details, documents, or sign-in information.",
        "Impersonate another person or harass, threaten, or discriminate against anyone.",
        "Send spam or use portal messages for ads or unrelated topics.",
        "Upload harmful code, viruses, or unlawful material.",
        "Scrape, copy, or collect other users' personal information without permission.",
        "Get around security controls, disrupt the service, or test for weaknesses without written permission from the project team.",
      ],
    },
    {
      id: "responsibilities-by-role",
      title: "Responsibilities by role",
      paragraphs: [
        "All users must act honestly, treat others with respect, protect information they see in Catalyst, and report errors, security concerns, or misuse to the OJT office or project team.",
      ],
      bullets: [
        "Students must provide accurate academic and internship details, submit real documents, and follow their OJT Adviser's instructions.",
        "Company Representatives must post accurate company and job details, assess applicants fairly, and use applicant information only for recruitment and placement.",
        "OJT Advisers must review only their assigned students, decide fairly, and keep student records private.",
        "Company Auditors must check verification details carefully and fairly, and must not share them outside their role.",
        "Administrators must manage accounts and settings carefully, view records only when needed, and protect their sign-in details.",
      ],
    },
    {
      id: "content-you-submit",
      title: "Content you submit",
      paragraphs: [
        "You keep the rights you hold in content you submit, such as applications, documents, and messages.",
        "You give Catalyst permission to store, process, and display that content only as needed to run the portal and related school processes.",
        "Upload only content you are allowed to share. Do not submit confidential company material or another person's personal information without permission.",
        "Catalyst may keep records of actions, reviews, and decisions for accuracy and accountability.",
      ],
    },
    {
      id: "changes-and-availability",
      title: "Changes and availability",
      paragraphs: [
        "Catalyst is a prototype. Features may change or be removed, and access may pause for maintenance or testing.",
        "The project team may update these Terms as Catalyst develops. Material changes will be announced, and you may be asked to accept the new version.",
        "Catalyst does not replace official school records, signed documents, or decisions made under school rules.",
      ],
    },
    {
      id: "privacy",
      title: "Privacy",
      paragraphs: [
        "The Privacy Notice explains what information Catalyst collects, how it is used, who may see it, and your rights under the Data Privacy Act of 2012.",
      ],
    },
    {
      id: "limits-and-legal-rights",
      title: "Limits and legal rights",
      paragraphs: [
        "Catalyst is provided for academic and testing purposes without a promise that it will always be accurate, available, or free of errors.",
        "Nothing in these Terms removes any right you have under the Data Privacy Act of 2012 or other Philippine law.",
        "Philippine law governs these Terms.",
      ],
    },
    {
      id: "questions",
      title: "Questions",
      paragraphs: [
        "For questions about these Terms, contact the OJT office or the Catalyst project team.",
      ],
    },
  ],
};

export const builtInPrivacyNotice: BuiltInCopy = {
  title: "Privacy Notice",
  summary:
    "Preliminary draft for capstone presentation and user testing. This Notice explains how Catalyst handles personal information under the principles of the Data Privacy Act of 2012 (RA 10173). Catalyst is a prototype and not an official College service.",
  sections: [
    {
      id: "purpose-of-this-notice",
      title: "Purpose of this Notice",
      paragraphs: [
        "This Notice explains how personal information is collected, used, shared, protected, and kept in Catalyst, a job and internship portal for La Concepcion College.",
        "This draft does not claim full compliance with RA 10173 or other regulations. The College must review and approve this Notice and the portal's practices before official use.",
        "The draft follows the principles of transparency, legitimate purpose, and proportionality.",
      ],
    },
    {
      id: "who-handles-your-information",
      title: "Who handles your information",
      paragraphs: [
        "The project team and authorized school staff manage the Catalyst prototype during testing.",
        "Once the College approves Catalyst for official use, the College is expected to act as the personal information controller. A designated Data Protection Officer (DPO) will handle privacy matters.",
      ],
    },
    {
      id: "what-information-we-collect",
      title: "What information we collect",
      paragraphs: [
        "Catalyst collects only information needed to run the portal and support job and internship activities.",
      ],
      bullets: [
        "Account details: name, email address, role, and sign-in information.",
        "Student details: student number, program, year level, and OJT Adviser assignment where needed.",
        "Company details: company name, address, contact details, and representative details.",
        "Internship details: listings, applications, offers, placement details, requirements, progress records, and evaluations.",
        "Verification materials: documents and details submitted by companies and representatives for review.",
        "Communications: messages, reports, and support requests sent through or about Catalyst.",
        "Technical details: basic logs such as sign-in activity and errors needed to run and protect the portal.",
      ],
      note: "Do not submit sensitive personal information unless a form asks for it or the OJT office tells you to do so.",
    },
    {
      id: "why-we-use-information",
      title: "Why we use information",
      paragraphs: [
        "Catalyst uses personal information only for stated, lawful purposes connected to the portal.",
      ],
      bullets: [
        "Create, verify, and manage accounts.",
        "Connect students with job and internship opportunities.",
        "Review applications, company verification, requirements, and internship progress.",
        "Send notices and answer questions or reports.",
        "Keep the portal secure, prevent misuse, and fix errors.",
        "Test and improve the prototype for academic presentation.",
      ],
      note: "Catalyst does not use personal information for unrelated advertising.",
    },
    {
      id: "legal-grounds",
      title: "Legal grounds",
      paragraphs: [
        "Under RA 10173, personal information must be processed for a legitimate purpose and must not be excessive. Depending on the purpose, Catalyst may rely on your consent, a contract or placement process, legitimate interests, a legal obligation, or another lawful ground under the Act.",
        "Sensitive personal information needs a specific condition under the Act. If consent is the basis, you may withdraw it, subject to lawful limits and processing that already happened.",
        "Accepting the Terms and Conditions is not blanket consent to all processing.",
      ],
    },
    {
      id: "who-can-see-information",
      title: "Who can see information",
      paragraphs: ["Access depends on your role and the work you need to do."],
      bullets: [
        "Students can see their own profile, applications, and internship records.",
        "Company Representatives can see details of applicants and interns connected to their company, only for recruitment and placement.",
        "OJT Advisers can see records of students assigned to them.",
        "Company Auditors can see company and representative details needed for verification.",
        "Administrators can see account and system details needed to manage the prototype.",
        "The project team may access information only for testing, maintenance, and support.",
        "Information may be disclosed to authorities only when law requires it or valid permission is given.",
      ],
      note: "Catalyst does not sell or rent personal information.",
    },
    {
      id: "how-we-protect-information",
      title: "How we protect information",
      paragraphs: [
        "The project team uses reasonable organizational and technical safeguards suitable for a prototype. Access is limited to users who need the information for their role.",
        "No system is completely secure, and Catalyst has not completed the security review needed for official school use.",
        "Keep your sign-in details private and report suspected unauthorized access, data loss, or misuse to the OJT office or project team promptly.",
      ],
    },
    {
      id: "how-long-we-keep-information",
      title: "How long we keep information",
      paragraphs: [
        "Catalyst keeps personal information only as long as needed for the purposes in this Notice or as required by law and school records rules.",
        "No final retention schedule exists for this prototype. The College must set and publish retention periods before official deployment.",
        "When information is no longer needed, it will be deleted, archived, or anonymized under applicable rules.",
      ],
    },
    {
      id: "your-rights",
      title: "Your rights",
      paragraphs: ["Under RA 10173, you have the right to:"],
      bullets: [
        "Be informed about how your personal information is collected and used.",
        "Object to processing in cases allowed by law.",
        "Access the personal information held about you.",
        "Correct information that is wrong or incomplete.",
        "Ask for erasure or blocking of information in cases allowed by law.",
        "Receive your information in a portable format where applicable.",
        "Withdraw consent where consent is the legal basis for processing.",
        "Complain to the National Privacy Commission and claim damages where the law allows.",
      ],
      note: "To use these rights, contact the OJT office or project team. You may need to verify your identity. Law or the rights of others may limit some requests.",
    },
    {
      id: "students-under-18",
      title: "Students under 18",
      paragraphs: [
        "Some students may be under 18. A student under 18 must use Catalyst only with the required parent or guardian involvement and under school rules and law.",
        "The College must approve a final procedure for minors before official deployment.",
      ],
    },
    {
      id: "cookies",
      title: "Cookies",
      paragraphs: [
        "Catalyst uses basic cookies needed to keep you signed in and protect your session. This prototype does not use optional analytics or advertising cookies. If that changes, this Notice will be updated.",
      ],
    },
    {
      id: "changes-to-this-notice",
      title: "Changes to this Notice",
      paragraphs: [
        "The project team may update this Notice as the prototype changes. Material changes will be announced in Catalyst, and the updated version will show a new date.",
      ],
    },
  ],
};

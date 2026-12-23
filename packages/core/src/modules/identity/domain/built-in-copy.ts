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
    "These Terms govern your use of Catalyst at La Concepcion College. The School academic rules also apply to your internship.",
  sections: [
    {
      id: "agreement",
      title: "Agreement to these Terms",
      paragraphs: [
        "These Terms are an agreement between you and La Concepcion College. They take effect when you sign in to Catalyst.",
        "These Terms sit beside the School rules for internships, the Student Handbook, and the Data Privacy Act of 2012. If a School rule conflicts with these Terms, the School rule applies.",
        "If you do not agree to these Terms, do not use Catalyst. Ask the OJT office for another way to complete your work.",
      ],
    },
    {
      id: "definitions",
      title: "Definitions",
      paragraphs: ["These words keep one meaning in these Terms."],
      bullets: [
        "Catalyst: the Catalyst Internship Portal of La Concepcion College.",
        "School: La Concepcion College, the operator of Catalyst.",
        "User: a person with a Catalyst account.",
        "Student: a User who completes an internship for a program of the School.",
        "Employer: a User who represents a company that offers an internship.",
        "OJT Adviser: the faculty User who reviews a Student placement and completion.",
        "Company Auditor: the School User who decides a company Review Request.",
        "Administrator: the School User who manages terms, rosters, access, and assignments.",
        "Records: the files, decisions, and totals that Catalyst holds for an internship.",
        "Placement clearance: the written decision that permits a Student to start the internship.",
      ],
    },
    {
      id: "accounts",
      title: "Accounts and access",
      paragraphs: [
        "One account holds one role. If your work needs two roles, ask the OJT office for a second account.",
        "Give accurate account details, and keep them current. Use only your own account.",
        "Keep your sign-in details private. Do not share a session or a screen during a private review.",
        "Tell the OJT office at once if another person uses your account without permission.",
        "The School can suspend or limit an account to protect records or other Users. A limit on portal access does not remove a right that the law gives you.",
      ],
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      paragraphs: [
        "Use Catalyst for School internship work only. The School does not permit the following acts.",
      ],
      bullets: [
        "Try to open a record that is not assigned to you.",
        "Copy data from Catalyst at scale or with automated tools.",
        "Upload harmful code, or content that is unlawful, abusive, or false.",
        "Sign for another person, or alter a signed document.",
        "Interfere with the service, or test it without written permission.",
        "Use another person's data for a purpose outside your assigned work.",
      ],
    },
    {
      id: "student-terms",
      title: "Student responsibilities",
      paragraphs: [
        "Send a true and complete initial folder. The folder holds the signed acceptance, the sealed Memorandum of Agreement, and the sealed Student Consent and Release.",
        "An accepted offer or an outside host does not give clearance to start. Your Adviser clears the folder first, and a returned folder needs a full corrected set.",
        "A receipt shows that your send reached the School. A receipt is not clearance.",
        "Your Adviser records hours from a signed Weekly Accomplishment Report. Hours count once for each signed report.",
        "To correct a signed total, submit a new report with a new supervisor signature. The earlier report and its decision stay in your record.",
        "The Performance Evaluation Form opens at the confirmed hours target for your program. Your Adviser signs it before your supervisor signs it.",
        "Your internship completes when your Adviser accepts your OJT Narrative Report. Your grade stays outside Catalyst.",
      ],
    },
    {
      id: "employer-terms",
      title: "Employer responsibilities",
      paragraphs: [
        "Publish only openings that exist, and describe them accurately. Keep the place, the schedule, and the deadline current.",
        "Answer each application that your queue holds. Give a reason when you decline an applicant.",
        "An offer is an invitation to start the School clearance process. It is not placement clearance.",
        "Read only the Files that an applicant submits, and the records of students hosted by your company. Do not ask for a clearance folder, a journal, or a Narrative Report.",
        "Keep company and representative evidence current. A pending or returned Review Request blocks publication.",
      ],
    },
    {
      id: "school-decisions",
      title: "School decisions",
      paragraphs: [
        "The Adviser decides clearance, counted hours, and completion for the assigned Student. The Company Auditor decides company and representative Review Requests.",
        "The School can correct a record that a mistake or a misuse affected. It keeps the earlier decision and the reason for the correction.",
        "For help with a decision, contact the OJT office. The School grievance process applies.",
      ],
    },
    {
      id: "fees",
      title: "Fees",
      paragraphs: [
        "The School does not charge a User for access to Catalyst.",
        "An employer and a Student agree on any internship allowance outside Catalyst. The School does not collect it.",
      ],
    },
    {
      id: "availability",
      title: "Availability and changes",
      paragraphs: [
        "The School aims to keep Catalyst available during school hours. Maintenance, an outage, or a security event can interrupt access.",
        "The School can add, change, or retire a feature. It gives notice when a change affects your records or your work.",
        "Keep your own copy of a document that you need outside Catalyst, such as a signed form that the School released to you.",
      ],
    },
    {
      id: "intellectual-property",
      title: "Intellectual property",
      paragraphs: [
        "The School owns Catalyst, its templates, and its forms. These Terms do not grant you a licence to copy or resell them.",
        "You keep the rights in the content that you create. You grant the School a licence to store, review, and keep that content for the internship process and its legal duties.",
        "Do not upload content that infringes another person's rights.",
      ],
    },
    {
      id: "disclaimers",
      title: "Disclaimers",
      paragraphs: [
        "Catalyst supports the School internship process. It does not replace the official School record, a signed paper, or a School decision.",
        "The School provides Catalyst as it is. It does not promise that the service will always be free of faults.",
        "Nothing in these Terms limits a right that the Data Privacy Act of 2012 gives you.",
      ],
    },
    {
      id: "liability",
      title: "Limitation of liability",
      paragraphs: [
        "To the extent that the law permits, the School is not liable for an indirect loss that arises from your use of Catalyst.",
        "The School remains responsible for its own acts under the law. This clause does not exclude a liability that the law does not allow the School to exclude.",
      ],
    },
    {
      id: "suspension",
      title: "Suspension and termination",
      paragraphs: [
        "The School can suspend an account during an investigation, or when a User misuses Catalyst.",
        "The School can close an account when the person leaves the School or the company. Records stay under the retention schedule.",
        "A suspension does not delete an official School record, or a record that the School must keep.",
      ],
    },
    {
      id: "privacy",
      title: "Privacy",
      paragraphs: [
        "The Privacy Notice explains what the School collects, who reads it, how long the School keeps it, and how to use your rights.",
        "Acceptance of these Terms is not consent to every use of your data.",
      ],
    },
    {
      id: "law-and-disputes",
      title: "Governing law and disputes",
      paragraphs: [
        "Philippine law governs these Terms.",
        "Raise a concern about the service with the OJT office first. The School grievance process applies.",
        "For a privacy concern, contact the Data Protection Officer. You can also complain to the National Privacy Commission.",
      ],
    },
    {
      id: "changes-to-these-terms",
      title: "Changes to these Terms",
      paragraphs: [
        "The School gives notice of a material change before the change applies to you. You accept the new version before you continue normal use.",
        "The version and the date at the top of this page identify the copy that you read. A new version does not change a signed record.",
      ],
    },
    {
      id: "contact",
      title: "Contact",
      paragraphs: [
        "For help with Catalyst, contact the OJT office. For a privacy question or a data rights request, contact the Data Protection Officer.",
      ],
      bullets: [
        "OJT office: [email address and telephone]",
        "Data Protection Officer: reachable through the OJT office",
        "Operator: La Concepcion College, [registered address]",
      ],
    },
  ],
};

export const builtInPrivacyNotice: BuiltInCopy = {
  title: "Privacy Notice",
  summary:
    "This Notice explains how La Concepcion College collects and uses personal data in Catalyst. You can read it without an account.",
  sections: [
    {
      id: "purpose-and-scope",
      title: "Purpose and scope",
      paragraphs: [
        "This Privacy Notice explains how La Concepcion College handles personal data in the Catalyst Internship Portal.",
        "It applies to every person who uses Catalyst or reads a public page. This includes students, employers, company managers, OJT advisers, and administrators.",
        "It does not cover a website that Catalyst links to. The operator of that website publishes its own privacy notice.",
      ],
    },
    {
      id: "who-is-responsible",
      title: "Who is responsible for your data",
      paragraphs: [
        "La Concepcion College is the personal information controller for the records in Catalyst. The School decides what Catalyst collects, why it collects it, and how long it keeps it.",
        "The School names a Data Protection Officer (DPO) for questions and data rights requests.",
      ],
      bullets: [
        "Controller: La Concepcion College, [registered address]",
        "Data Protection Officer: the School Data Protection Officer",
        "Contact: the OJT office passes a request to the Data Protection Officer",
        "Office hours: [OJT office hours]",
      ],
    },
    {
      id: "what-we-collect",
      title: "Personal data we collect",
      paragraphs: [
        "Catalyst collects only the records that the internship process needs. It does not collect payment details.",
      ],
      bullets: [
        "Account and identity data: name, student number or work email address, role, and sign-in details.",
        "Placement data: company, program, section, term, adviser, and the placement route.",
        "Clearance documents: the signed acceptance, the sealed Memorandum of Agreement, and the sealed Student Consent and Release.",
        "Internship records: journal notes, signed Weekly Accomplishment Reports, and the counted hours.",
        "Completion records: the Performance Evaluation Form and the OJT Narrative Report.",
        "Company records: registration evidence, representative authority evidence, and review decisions.",
        "Support and technical data: messages to the OJT office, and logs that keep the service secure.",
      ],
    },
    {
      id: "why-and-legal-basis",
      title: "Why we use your data, and our legal bases",
      paragraphs: [
        "The School uses each record for a stated purpose. The legal basis appears beside that purpose.",
      ],
      bullets: [
        "Create and protect your account, and confirm your role. Basis: contract, and the School rules that govern the portal.",
        "Check placement clearance before a student starts work. Basis: contract, and the School academic rules.",
        "Record signed hours once, and decide the final completion. Basis: contract, and the School academic rules.",
        "Keep official school records for audit and legal duties. Basis: legal obligation.",
        "Protect the service, prevent misuse, and repair faults. Basis: the School legitimate interests, within the law.",
        "Send a message that the internship process needs. Basis: contract.",
        "Process sensitive personal information, such as signed documents or health-related notes in a report. Basis: the specific legal ground that applies, confirmed by the School.",
      ],
    },
    {
      id: "who-can-read-it",
      title: "Who can read your data",
      paragraphs: [
        "Access follows the work. Catalyst checks your role and your record before it shows a page or a file.",
      ],
      bullets: [
        "Your OJT adviser reads your placement records, your signed reports, and your Narrative Report.",
        "The OJT office and School staff read the records that their assigned work needs.",
        "An employer reads your application files and the records of students hosted by that company.",
        "An employer does not read your clearance folder, your journal notes, or your Narrative Report.",
        "A Company Auditor reads company evidence and review decisions, and does not read student internship records.",
        "Service providers process data under a written agreement, and only on School instructions.",
      ],
      note: "The School does not sell personal data.",
    },
    {
      id: "storage-and-transfers",
      title: "Storage and transfers",
      paragraphs: [
        "Catalyst stores records on servers in [hosting region]. Service providers may process data outside that region.",
        "When data leaves the Philippines, the School applies the safeguards that the Data Privacy Act of 2012 and its rules need.",
        "Signed papers stay in private storage. Catalyst does not send sensitive files as email attachments.",
      ],
    },
    {
      id: "retention",
      title: "How long we keep your data",
      paragraphs: [
        "The School keeps each record for the period that its retention schedule and the law need. The period depends on the record type.",
      ],
      bullets: [
        "Active placement records: [retention period]",
        "Signed reports and counted hours: [retention period]",
        "Completion records and the Narrative Report: [retention period]",
        "Company evidence and review decisions: [retention period]",
        "Technical logs: [retention period]",
      ],
      note: "After the retention period, the School deletes or archives the record. A backup copy ends when the backup cycle ends.",
    },
    {
      id: "how-we-protect-it",
      title: "How we protect your data",
      paragraphs: [
        "Catalyst checks the role and the record on the server for every page, download, and export. The School logs review access to company evidence.",
        "The School applies technical and organizational measures that fit the risk. These measures cover access control, encryption in transit, monitoring, and staff confidentiality.",
        "Catalyst does not write file contents to application logs.",
      ],
    },
    {
      id: "your-rights",
      title: "Your rights",
      paragraphs: [
        "The Data Privacy Act of 2012 gives you rights over your personal data. The School honors each right within the law.",
      ],
      bullets: [
        "Know whether the School holds your data, and receive a copy.",
        "Correct a record that is wrong or incomplete.",
        "Object to a use that the law lets you object to.",
        "Ask the School to block or erase a record.",
        "Ask for your data in a portable form.",
        "Withdraw consent where consent is the basis for a use, without affecting an earlier lawful use.",
        "Complain to the School, and to the National Privacy Commission.",
        "Claim damages where the law gives you that right.",
      ],
      note: "A request does not need a Catalyst account. Ask the DPO, and expect an answer within the period the law sets.",
    },
    {
      id: "decisions-about-you",
      title: "Decisions about you",
      paragraphs: [
        "Your adviser, your supervisor, and the Company Auditor make the decisions that this process needs. Catalyst records each decision and the person who made it.",
        "Catalyst does not make an automated decision that produces a legal effect for you. It only applies the rules that the School sets.",
        "Your grade stays outside Catalyst and follows School rules.",
      ],
    },
    {
      id: "guardians",
      title: "Guardians and other signers",
      paragraphs: [
        "The Student Consent and Release records a guardian permission for the internship. It is not blanket consent to process personal data.",
        "A guardian or a company signer can appear in a record without a Catalyst account. The School gives the applicable notice through its collection process.",
      ],
    },
    {
      id: "changes-to-this-notice",
      title: "Changes to this Notice",
      paragraphs: [
        "The School updates this Notice when its process, its providers, or the law changes.",
        "The version and the date at the top of this page identify the copy that you read. The School gives notice of a material change.",
      ],
    },
    {
      id: "how-to-ask",
      title: "How to contact us",
      paragraphs: [
        "For a privacy question or a data rights request, contact the School Data Protection Officer. You do not need a Catalyst account.",
        "You can also ask the OJT office, and the office passes your request to the DPO.",
      ],
      bullets: [
        "Data Protection Officer: reachable through the OJT office",
        "OJT office: [email address and telephone]",
        "National Privacy Commission: privacy.gov.ph",
      ],
    },
  ],
};

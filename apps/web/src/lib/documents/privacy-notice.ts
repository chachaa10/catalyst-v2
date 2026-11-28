import type { SchoolDocument } from "./document-content.js";

/**
 * The Privacy Notice that the page shows. The school fills each bracketed
 * field and approves the text before a pilot with real records.
 */
export const privacyNotice: SchoolDocument = {
  title: "Privacy Notice",
  version: "1.0",
  updated: "27 November 2026",
  summary:
    "This Notice explains how La Concepcion College collects and uses personal data in Catalyst. You can read it without an account.",
  sections: [
    {
      id: "purpose-and-scope",
      title: "Purpose and scope",
      paragraphs: [
        "This Privacy Notice explains how La Concepcion College handles personal data in the Catalyst Internship Portal.",
        "It applies to every person who uses Catalyst or reads a public page. This includes students, employers, company auditors, OJT advisers, and administrators.",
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

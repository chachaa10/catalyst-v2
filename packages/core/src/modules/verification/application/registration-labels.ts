export const registrationLabels = {
  address: "Registered address",
  authority: "Authority evidence",
  branches: "Branch locations",
  business: "Business evidence",
  city: "City",
  companyName: "Legal name",
  contactEmail: "Company email",
  contactPhone: "Company phone",
  fullName: "Representative name",
  industry: "Industry",
  jobTitle: "Job title",
  organizationType: "Organization type",
  province: "Province",
  registrationNumber: "Registration number",
} as const;

export const proposalLabels = Object.fromEntries(
  Object.entries(registrationLabels).filter(([key]) =>
    [
      "companyName",
      "industry",
      "address",
      "contactEmail",
      "contactPhone",
      "business",
    ].includes(key)
  )
);

export const rejectionCategories = [
  "False documents",
  "Unverifiable business",
  "Invalid authority",
  "School ineligibility",
  "Confirmed duplicate",
  "Suspected fraud",
  "Serious violation",
  "Other",
] as const;

export const registrationFieldKeys = Object.keys(registrationLabels);

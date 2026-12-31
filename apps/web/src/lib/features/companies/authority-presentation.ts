const humanize = (value: string) => {
  const spaced = value.replaceAll(/[_-]+/gu, " ").trim().toLowerCase();

  if (spaced.length === 0) {
    return value;
  }

  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
};

const authorityFieldLabels = new Map([
  ["address", "Registered address"],
  ["authority", "Representative authority"],
  ["email", "Account email"],
  ["fullName", "Representative name"],
  ["jobTitle", "Job title"],
  ["registeredName", "Legal name"],
]);

export const authorityFieldLabel = (field: string) =>
  authorityFieldLabels.get(field) ?? humanize(field);

const authorityValueLimits = new Map([
  ["address", 500],
  ["email", 254],
  ["fullName", 150],
  ["registeredName", 255],
]);

export const authorityValueLimit = (field: string) =>
  authorityValueLimits.get(field) ?? 100;

export const authorityFieldOptions = (student: boolean) =>
  student
    ? [
        { label: "Registered address", value: "address" },
        { label: "Legal name", value: "registeredName" },
      ]
    : [
        { label: "Registered address", value: "address" },
        { label: "Legal name", value: "registeredName" },
        { label: "Representative name", value: "fullName" },
        { label: "Job title", value: "jobTitle" },
        { label: "Account email", value: "email" },
      ];

export const authorityChange = (student: boolean, own: boolean) =>
  student || own;

export const authorityActionLabel = (input: {
  change: boolean;
  pending: string;
  represented: boolean;
}) => {
  if (input.pending === "submit") {
    return "Submitting…";
  }

  if (input.change) {
    return "Submit correction";
  }

  return input.represented ? "Request replacement" : "Claim company";
};

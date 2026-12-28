export const daysFromForm = (formData: FormData) => {
  interface DraftDay {
    accomplishments: FormDataEntryValue;
    status?: FormDataEntryValue | null;
    workDate: string;
  }

  const rows = new Map<string, DraftDay>();

  const entryFor = (workDate: string) => {
    const existing = rows.get(workDate);

    if (existing !== undefined) {
      return existing;
    }

    const created: DraftDay = {
      accomplishments: "",
      workDate,
    };

    rows.set(workDate, created);

    return created;
  };

  for (const [key, value] of formData.entries()) {
    if (key.startsWith("accomplishment_")) {
      entryFor(key.slice("accomplishment_".length)).accomplishments = value;
    }

    if (key.startsWith("status_")) {
      const day = entryFor(key.slice("status_".length));
      const status = value === "" ? null : value;
      day.status = day.status === undefined ? status : "duplicate";
    }
  }

  return [...rows.values()];
};

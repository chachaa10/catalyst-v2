import { goto } from "$app/navigation";

export const applyFilters = (event: SubmitEvent) => {
  event.preventDefault();

  const form = event.currentTarget;

  if (!(form instanceof HTMLFormElement)) {
    return;
  }

  const params = new URLSearchParams();

  for (const [key, value] of new FormData(form)) {
    if (value instanceof File) {
      continue;
    }

    if (value.trim() !== "") {
      params.set(key, value);
    }
  }

  void goto(`${location.pathname}?${params.toString()}`, { reset: false });
};

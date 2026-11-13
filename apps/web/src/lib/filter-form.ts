import { goto } from "$app/navigation";

/**
 * Submit a GET filter form without a full page load.
 * The browser reloads the document for a native GET submit.
 * The helper drops empty fields so the URL stays short.
 */
export const applyFilters = (event: SubmitEvent): void => {
  event.preventDefault();

  const form = event.currentTarget;
  if (!(form instanceof HTMLFormElement)) {
    return;
  }

  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    if (typeof value === "string" && value.trim() !== "") {
      params.set(key, value);
    }
  }

  void goto(`${location.pathname}?${params.toString()}`, { reset: false });
};

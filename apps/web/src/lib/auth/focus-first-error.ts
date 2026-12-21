export const focusFirstError = () => {
  const invalid = document.querySelector<HTMLElement>('[aria-invalid="true"]');

  const target =
    invalid ?? document.querySelector<HTMLElement>("[data-auth-alert='true']");

  target?.focus();
};

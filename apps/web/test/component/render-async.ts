import { render } from "@testing-library/svelte";
import { tick } from "svelte";

export const renderAsync = async (...args: Parameters<typeof render>) => {
  const result = render(...args);

  await tick();
  await tick();

  return result;
};

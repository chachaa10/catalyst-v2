import { tv, type VariantProps } from "tailwind-variants";

export const codeBlockLineVariants = tv({
  base: "before:text-muted-foreground after:text-muted-foreground relative -mx-3 block min-h-lh px-3 group-data-[size=sm]/code-block:-mx-2.5 group-data-[size=sm]/code-block:px-2.5 before:min-w-6 before:text-end after:absolute after:start-1 after:top-0 after:select-none in-data-numbered:col-span-2 in-data-numbered:grid in-data-numbered:grid-cols-subgrid in-data-numbered:gap-x-3 in-data-numbered:[counter-increment:line] in-data-numbered:before:content-[counter(line)] in-data-numbered:before:select-none in-data-numbered:supports-[content:counter(line)_/_'']:before:content-[counter(line)_/_'']",
  variants: {
    variant: {
      default: "",
      added: "bg-muted after:content-['+']",
      removed: "bg-destructive/10 after:text-destructive after:content-['−']",
      highlighted: "bg-muted",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type CodeBlockLineVariant = VariantProps<
  typeof codeBlockLineVariants
>["variant"];

export type CodeBlockLineToken = {
  content: string;
  style?: string;
  class?: string;
};

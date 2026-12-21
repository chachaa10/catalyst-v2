import { tv, type VariantProps } from "tailwind-variants";

export const codeBlockVariants = tv({
  base: "has-[>[data-slot=code-block-content]:focus-visible]:ring-ring/50 group/code-block relative flex w-full min-w-0 flex-col overflow-hidden rounded-lg text-sm has-[>[data-slot=code-block-content]:focus-visible]:ring-3 data-[size=sm]:text-xs",
  variants: {
    variant: {
      default:
        "border-input text-foreground dark:bg-input/30 has-[>[data-slot=code-block-content]:focus-visible]:border-ring border",
      destructive:
        "border-destructive/30 text-destructive dark:border-destructive/40 border",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type CodeBlockVariant = VariantProps<
  typeof codeBlockVariants
>["variant"];
export type CodeBlockSize = "default" | "sm";

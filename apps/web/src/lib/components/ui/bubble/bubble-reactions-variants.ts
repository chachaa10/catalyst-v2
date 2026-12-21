import { tv, type VariantProps } from "tailwind-variants";

export const bubbleReactionsVariants = tv({
  base: "ring-card bg-muted absolute z-10 flex w-fit shrink-0 items-center justify-center gap-1 rounded-full px-1.5 py-0.5 text-sm ring-3 has-[button]:p-0",
  variants: {
    side: {
      top: "top-0 -translate-y-3/4",
      bottom: "bottom-0 translate-y-3/4",
    },
    align: {
      start: "left-3",
      end: "right-3",
    },
  },
  defaultVariants: {
    side: "bottom",
    align: "end",
  },
});

export type BubbleReactionsSide = VariantProps<
  typeof bubbleReactionsVariants
>["side"];
export type BubbleReactionsAlign = VariantProps<
  typeof bubbleReactionsVariants
>["align"];

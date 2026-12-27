import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-3 rounded-md border-2 border-[var(--tinta)] text-center leading-tight font-extrabold transition-colors duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--tinta)] text-[var(--papel)] hover:bg-[#33322f] active:bg-[#4a4944] disabled:border-[#6b6a64] disabled:bg-[#6b6a64] aria-disabled:border-[#6b6a64] aria-disabled:bg-[#6b6a64]",
        sign: "border-[var(--placa)] bg-[var(--placa)] text-[var(--tinta)] hover:border-[var(--papel)] hover:bg-[var(--papel)] active:bg-[var(--apagado)]",
        ticket:
          "bg-[var(--placa)] text-[var(--tinta)] hover:bg-[var(--placa-escura)] active:bg-[var(--placa-escura)] disabled:border-[#6b6a64] disabled:bg-[var(--apagado)] disabled:text-[#55534c]",
        outline:
          "bg-transparent text-current hover:bg-[var(--tinta)] hover:text-[var(--papel)] disabled:border-[#6b6a64] disabled:bg-transparent disabled:text-[#6b6a64]",
      },
      size: {
        default: "min-h-12 px-5 pt-[0.7rem] pb-[0.5rem] text-[1.0625rem]",
        lg: "min-h-16 px-7 pt-[1rem] pb-[0.75rem] text-[1.3125rem]",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };

import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-md border-2 border-input bg-[var(--papel)] px-3 pt-1 text-[1.0625rem] caret-[var(--tinta)] placeholder:text-muted-foreground disabled:cursor-not-allowed aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/app/components/ui/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        ghost:
          "text-gray-800 disabled:text-gray-300 hover:bg-gray-100 hover:text-black",
        primary: "bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white hover:from-[#5558E3] hover:to-[#7C3AED] hover:shadow-lg hover:shadow-[#6366F1]/50 disabled:opacity-50 disabled:from-gray-400 disabled:to-gray-500",
        outline:
          "border border-2 border-[#6366F1] text-[#ececec] hover:bg-gradient-to-r hover:from-[#6366F1] hover:to-[#8B5CF6] hover:border-[#8B5CF6] hover:shadow-lg hover:shadow-[#6366F1]/30",
        stop: "bg-red-500 text-white hover:bg-red-600 disabled:bg-red-300",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-10 w-10 rounded-full [&_svg]:size-6",
        iconSmall: "h-8 w-8 rounded-full [&_svg]:size-6",
        iconTiny: "h-6 w-6 rounded-full",
      },
    },
    defaultVariants: {
      variant: "ghost",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
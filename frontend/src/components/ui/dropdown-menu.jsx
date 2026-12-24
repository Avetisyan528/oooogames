"use client";
import * as React from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { cn } from "../../lib/utils";

export const DropdownMenu = DropdownMenuPrimitive.Root,
  DropdownMenuTrigger = DropdownMenuPrimitive.Trigger,
  DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

export const DropdownMenuContent = React.forwardRef(({ className, sideOffset = 8, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content ref={ref} sideOffset={sideOffset} className={cn("dropdown-content", className)} {...props} />
  </DropdownMenuPrimitive.Portal>
));

/** A choice in a radio group, with a check mark on the selected one. */
export const DropdownMenuRadioItem = React.forwardRef(({ className, children, ...props }, ref) => (
  <DropdownMenuPrimitive.RadioItem ref={ref} className={cn("dropdown-item", className)} {...props}>
    {children}
    <DropdownMenuPrimitive.ItemIndicator className="dropdown-indicator">
      <Check size={14} aria-hidden="true" />
    </DropdownMenuPrimitive.ItemIndicator>
  </DropdownMenuPrimitive.RadioItem>
));

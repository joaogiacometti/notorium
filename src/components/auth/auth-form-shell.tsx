"use client";

import type { ComponentProps, ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface AuthFormShellProps extends ComponentProps<"div"> {
  heading: string;
  subheading: string;
  footer: ReactNode;
  children: ReactNode;
}

export function AuthFormShell({
  heading,
  subheading,
  footer,
  children,
  className,
  ...props
}: Readonly<AuthFormShellProps>) {
  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="overflow-hidden rounded-3xl p-0">
        <CardContent className="p-0">
          <div className="p-6 sm:p-8 md:p-10 [&_input]:h-11 [&_button[type=submit]]:h-11 [&_button[type=submit]]:text-base">
            <div className="mb-4 flex flex-col gap-2 text-center md:mb-6">
              <h1 className="text-2xl font-bold tracking-tight">{heading}</h1>
              <p className="text-base text-muted-foreground">{subheading}</p>
            </div>
            {children}
            <p className="mt-5 text-center text-sm leading-relaxed text-muted-foreground [&_a]:ml-1 [&_a]:rounded-sm [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 [&_a]:transition-colors [&_a]:hover:text-foreground [&_a]:hover:underline [&_a]:focus-visible:outline-none [&_a]:focus-visible:ring-2 [&_a]:focus-visible:ring-ring [&_a]:focus-visible:ring-offset-2">
              {footer}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

import type { ReactNode } from "react";

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="border-b border-on-dark/12 bg-indigo text-on-dark">
      <header className="mx-auto flex max-w-[1440px] flex-col justify-center gap-3 px-4 py-4 sm:px-6 lg:min-h-[4.5rem] lg:flex-row lg:items-center lg:justify-between lg:py-3.5">
        <div className="min-w-0 space-y-1">
          <h1 className="font-heading text-xl leading-tight font-semibold tracking-tight text-on-dark sm:text-2xl">
            {title}
          </h1>
          <p className="text-xs leading-relaxed text-on-dark/75 sm:truncate sm:text-sm">
            {subtitle}
          </p>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </header>
    </div>
  );
}

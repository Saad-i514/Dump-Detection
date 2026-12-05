import type { ReactNode } from "react";

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="border-b border-white/10 bg-navy text-white">
      <header className="mx-auto flex max-w-[1440px] flex-col justify-center gap-3 px-4 py-2.5 sm:px-5 lg:min-h-16 lg:flex-row lg:items-center lg:justify-between lg:py-2.5">
        <div className="min-w-0 space-y-0.5">
          <h1 className="text-lg leading-tight font-bold tracking-tight text-white sm:text-xl">
            {title}
          </h1>
          <p className="truncate text-xs leading-tight text-slate-300">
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

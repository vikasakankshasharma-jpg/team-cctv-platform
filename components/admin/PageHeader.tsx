import { type LucideIcon } from "lucide-react";
import { BackButton } from "./BackButton";
interface PageHeaderProps {
  icon: LucideIcon;
  title: React.ReactNode;
  description: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}

/**
 * Reusable page header for all admin catalog/management pages.
 * Quiet Hardware Precision — compact, dual-mode, zero decorative bloat.
 */
export function PageHeader({ icon: Icon, title, description, badge, action }: PageHeaderProps) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 mb-4 border-b border-border min-w-0">
      <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
        <BackButton />

        <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
          <Icon className="w-4 h-4 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center flex-wrap gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight leading-snug">{title}</h1>
            {badge && (
              <span className="text-[11px] font-semibold text-muted-foreground bg-secondary border border-border px-2 py-0.5 rounded-md shrink-0">
                {badge}
              </span>
            )}
          </div>
          <p className="text-muted-foreground text-xs sm:text-sm leading-snug mt-0.5">{description}</p>
        </div>
      </div>

      {action && (
        <div className="flex flex-wrap items-center gap-2 min-w-0 lg:justify-end">
          {action}
        </div>
      )}
    </div>
  );
}

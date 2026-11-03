import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="bg-primary/10 text-primary mb-4 flex size-11 items-center justify-center rounded-xl">
        <Icon className="size-5" />
      </div>
      <h3 className="font-semibold">{title}</h3>
      {children && <div className="text-muted-foreground mt-1.5 max-w-md text-sm">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

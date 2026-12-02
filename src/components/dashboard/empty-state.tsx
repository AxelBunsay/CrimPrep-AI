import type { LucideIcon } from "lucide-react";

export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="grid min-h-40 place-items-center rounded-md border border-dashed border-border/80 text-center">
      <div><Icon className="mx-auto text-secondary" size={24} /><p className="mt-3 text-sm font-medium text-primary">{title}</p><p className="mt-1 max-w-xs text-xs leading-5 text-secondary">{description}</p></div>
    </div>
  );
}

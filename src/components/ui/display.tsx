import type { ComponentProps, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section className={cn("border-border bg-background rounded-[var(--radius-card)] border p-4 sm:p-5", className)} {...props} />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("mb-3 text-base font-semibold", className)} {...props} />;
}

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", {
  variants: {
    tone: {
      neutral: "bg-surface text-muted-foreground border border-border",
      primary: "bg-primary/10 text-primary",
      success: "bg-success/12 text-success",
      warning: "bg-warning/12 text-warning",
      danger: "bg-danger/12 text-danger",
      info: "bg-info/12 text-info",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
        {description ? <p className="text-muted-foreground mt-1 text-sm">{description}</p> : null}
      </div>
      {/* On phones the main action (written last) comes first */}
      {actions ? (
        <div className="flex flex-wrap gap-2 sm:shrink-0 [&>*:last-child]:order-first sm:[&>*:last-child]:order-none">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-border text-muted-foreground flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-dashed p-8 text-center text-sm">
      <p>{title}</p>
      {action}
    </div>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  title?: ReactNode;
  children?: ReactNode;
}) {
  const tones = {
    info: "border-info/30 bg-info/8 text-info",
    warning: "border-warning/30 bg-warning/8 text-warning",
    danger: "border-danger/30 bg-danger/8 text-danger",
    success: "border-success/30 bg-success/8 text-success",
  };
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-md border p-3 text-sm", tones[tone])}>
      {title ? <p className="font-medium">{title}</p> : null}
      {children ? <div className={cn(title && "mt-1", "text-foreground/90")}>{children}</div> : null}
    </div>
  );
}

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="border-border overflow-x-auto rounded-[var(--radius-card)] border">
      <table className={cn("w-full text-left text-sm", className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: ComponentProps<"th">) {
  return <th className={cn("bg-surface text-muted-foreground px-3 py-2 text-xs font-medium", className)} {...props} />;
}
export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-border border-t px-3 py-2 align-middle", className)} {...props} />;
}

export function CapToken({ number, goalkeeper, className }: { number: number | null; goalkeeper?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "tabular inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        goalkeeper ? "bg-danger text-white" : "bg-primary text-primary-foreground",
        number == null && "bg-surface text-muted-foreground border-border border",
        className,
      )}
    >
      {number ?? "–"}
    </span>
  );
}

export function StatCard({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="tabular text-xl leading-tight font-semibold xl:text-2xl">{value}</span>
      {hint ? <span className="text-muted-foreground text-xs">{hint}</span> : null}
    </Card>
  );
}

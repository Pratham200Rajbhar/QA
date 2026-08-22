import { severity, health, issueStatus, type SeverityLevel, type HealthStatus, type IssueStatusKey } from "@/lib/theme";
import { cn } from "@/lib/utils";

type SeverityBadgeProps = {
  level: SeverityLevel;
  className?: string;
};

export function SeverityBadge({ level, className }: SeverityBadgeProps) {
  const token = severity[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight shadow-2xs transition-colors",
        token.badge,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", token.dot)} />
      {token.label}
    </span>
  );
}

type HealthStatusBadgeProps = {
  status: HealthStatus;
  className?: string;
};

export function HealthStatusBadge({ status, className }: HealthStatusBadgeProps) {
  const token = health[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight shadow-2xs transition-colors",
        token.badge,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", token.dot)} />
      {token.label}
    </span>
  );
}

type IssueStatusBadgeProps = {
  status: IssueStatusKey;
  className?: string;
};

export function IssueStatusBadge({ status, className }: IssueStatusBadgeProps) {
  const token = issueStatus[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight shadow-2xs transition-colors",
        token.classes,
        className
      )}
    >
      {token.label}
    </span>
  );
}

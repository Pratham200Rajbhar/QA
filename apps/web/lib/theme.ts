/**
 * Design tokens for Clarity QA Dashboard.
 * Reference token names in components to adhere to CLAUDE.md strict styling.
 */

export const severity = {
  high: {
    label: "High",
    badge: "bg-rose-50 text-rose-700 border-rose-200/80 shadow-2xs font-semibold",
    dot: "bg-rose-500 animate-pulse",
    bar: "bg-rose-500",
    text: "text-rose-600",
  },
  medium: {
    label: "Medium",
    badge: "bg-amber-50 text-amber-800 border-amber-200/80 shadow-2xs font-semibold",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    text: "text-amber-600",
  },
  low: {
    label: "Low",
    badge: "bg-slate-100 text-slate-700 border-slate-200/80 shadow-2xs font-medium",
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    text: "text-slate-600",
  },
} as const;

export const health = {
  healthy: {
    label: "Healthy",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200/80 shadow-2xs font-semibold",
    dot: "bg-emerald-500",
  },
  degraded: {
    label: "Degraded",
    badge: "bg-amber-50 text-amber-800 border-amber-200/80 shadow-2xs font-semibold",
    dot: "bg-amber-500",
  },
  failing: {
    label: "Failing",
    badge: "bg-rose-50 text-rose-700 border-rose-200/80 shadow-2xs font-semibold",
    dot: "bg-rose-500 animate-pulse",
  },
} as const;

export const issueStatus = {
  open: {
    label: "Open",
    classes: "bg-blue-50 text-blue-700 border-blue-200/80 font-semibold",
  },
  investigating: {
    label: "Investigating",
    classes: "bg-purple-50 text-purple-700 border-purple-200/80 font-semibold",
  },
  resolved: {
    label: "Resolved",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200/80 font-semibold",
  },
  ignored: {
    label: "Ignored",
    classes: "bg-slate-100 text-slate-500 border-slate-200 font-medium",
  },
} as const;

export type SeverityLevel = keyof typeof severity;
export type HealthStatus = keyof typeof health;
export type IssueStatusKey = keyof typeof issueStatus;

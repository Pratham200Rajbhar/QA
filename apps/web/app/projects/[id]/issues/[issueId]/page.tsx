import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MOCK_ISSUE_DETAIL, MOCK_PROJECTS } from "@/lib/mock-data";
import { SeverityBadge } from "@/components/SeverityBadge";
import { IssueDetailClient } from "@/components/IssueDetailClient";

type Params = {
  params: Promise<{ id: string; issueId: string }>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { issueId } = await params;
  return {
    title: `Issue #${issueId} — Clarity QA`,
    description: "Detailed issue breakdown with AI-powered root cause and fix suggestions.",
  };
}

export default async function IssueDetailPage({ params }: Params) {
  const { id, issueId } = await params;
  const projectId = Number(id);

  // TODO: Replace with real API calls:
  // const [issue, project] = await Promise.all([
  //   api.issues.get(Number(issueId)),
  //   api.projects.status(projectId),
  // ]);

  const project = MOCK_PROJECTS.find((p) => p.id === projectId);
  const issue = MOCK_ISSUE_DETAIL;
  if (!project || !issue) notFound();

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground transition-colors">
          Projects
        </Link>
        {" / "}
        <Link
          href={`/projects/${projectId}`}
          className="hover:text-foreground transition-colors"
        >
          {project.name}
        </Link>
        {" / "}
        <span className="text-foreground">Issue #{issueId}</span>
      </nav>

      {/* Issue header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-3">
            <SeverityBadge level={issue.severity} />
            <span className="text-xs text-muted-foreground">
              {issue.issue_type.replace(/_/g, " ")}
            </span>
          </div>
          <p
            className="text-sm font-medium text-foreground break-all"
            title={issue.page_url}
          >
            {issue.page_url}
          </p>
        </div>
      </div>

      {/* Signal breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SignalCard
          label="Script Errors"
          rate={issue.script_error_rate}
          weight="heaviest"
        />
        <SignalCard label="Rage Clicks" rate={issue.rage_click_rate} weight="heavy" />
        <SignalCard label="Dead Clicks" rate={issue.dead_click_rate} />
        <SignalCard label="Quick Backs" rate={issue.quickback_rate} />
      </div>

      {/* Session volume summary card */}
      <div className="rounded-xl border border-neutral-200/90 bg-white p-4 flex flex-wrap items-center justify-between gap-4 text-xs shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="text-neutral-500 font-medium">Session Volume:</span>
          <span className="font-mono font-bold text-neutral-900 bg-neutral-100 px-2 py-0.5 rounded">
            {issue.session_count.toLocaleString()} sessions
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-neutral-500 font-medium">Severity Score:</span>
          <span className="font-mono font-bold text-neutral-900 bg-neutral-100 px-2 py-0.5 rounded">
            {issue.severity_score.toFixed(1)} / 100
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-neutral-500 font-medium">First Seen:</span>
          <span className="font-semibold text-neutral-900">
            {new Date(issue.first_seen).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-neutral-500 font-medium">Last Seen:</span>
          <span className="font-semibold text-neutral-900">
            {new Date(issue.last_seen).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
      </div>

      {/* Client shell: status control + suggestion panel */}
      <IssueDetailClient issue={issue} />
    </div>
  );
}

function SignalCard({
  label,
  rate,
  weight,
}: {
  label: string;
  rate: number;
  weight?: "heaviest" | "heavy";
}) {
  const pct = (rate * 100).toFixed(1);
  const isElevated = rate > 0.15;
  return (
    <div className="rounded-xl border border-neutral-200/90 bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">{label}</span>
        {isElevated && (
          <span className="size-2 rounded-full bg-red-500 animate-pulse" />
        )}
      </div>
      <p
        className={`text-2xl font-bold tracking-tight mt-1.5 font-mono ${
          isElevated
            ? weight === "heaviest"
              ? "text-red-600"
              : weight === "heavy"
              ? "text-amber-600"
              : "text-neutral-900"
            : "text-neutral-900"
        }`}
      >
        {pct}%
      </p>
      <div className="w-full bg-neutral-100 h-1.5 rounded-full mt-2 overflow-hidden">
        <div
          className={`h-full rounded-full ${
            isElevated
              ? weight === "heaviest"
                ? "bg-red-500"
                : "bg-amber-500"
              : "bg-neutral-400"
          }`}
          style={{ width: `${Math.min(rate * 100, 100)}%` }}
        />
      </div>
    </div>
  );
}

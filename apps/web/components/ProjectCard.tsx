import Link from "next/link";
import { Clock, Layers, Zap, ArrowUpRight, ShieldCheck } from "lucide-react";
import { type Project } from "@/lib/api-client";
import { HealthStatusBadge } from "@/components/SeverityBadge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { type HealthStatus } from "@/lib/theme";

type ProjectCardProps = {
  project: Project;
};

function formatRelativeTime(dateStr: string | null): string {
  if (!dateStr) return "Never";
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function ProjectCard({ project }: ProjectCardProps) {
  const displayStatus = project.ingestion_status as HealthStatus;
  const totalBudget = project.requests_used_today + project.requests_remaining_today;
  const budgetPercentage = Math.round((project.requests_used_today / (totalBudget || 1)) * 100);

  return (
    <Link href={`/projects/${project.id}`} className="block group focus-visible:outline-none">
      <Card className="h-full border border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-xs transition-all duration-200 rounded-2xl group-focus-visible:ring-2 group-focus-visible:ring-slate-900 flex flex-col justify-between overflow-hidden">
        <div>
          <CardHeader className="pb-4 pt-5 px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
                  <ShieldCheck className="size-3 text-emerald-600 shrink-0" />
                  <span>ID: {project.clarity_project_id}</span>
                </div>
                <h2 className="text-base font-bold text-slate-900 truncate tracking-tight group-hover:text-blue-600 transition-colors flex items-center gap-1.5">
                  <span>{project.name}</span>
                  <ArrowUpRight className="size-4 opacity-0 -translate-y-0.5 translate-x-0.5 group-hover:opacity-100 group-hover:translate-y-0 group-hover:translate-x-0 transition-all text-blue-600" />
                </h2>
              </div>
              <HealthStatusBadge status={displayStatus} />
            </div>
          </CardHeader>

          <CardContent className="px-5 pb-4 pt-0 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold">
                  <Layers className="size-3.5 text-slate-400" />
                  <span>Open Issues</span>
                </div>
                <p
                  className={`text-xl font-extrabold tracking-tight mt-1 font-mono ${
                    project.open_issue_count > 0 ? "text-amber-600" : "text-slate-900"
                  }`}
                >
                  {project.open_issue_count}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/80 border border-slate-100 p-3">
                <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Zap className="size-3.5 text-slate-400" />
                    <span>Budget</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-slate-400">
                    {budgetPercentage}%
                  </span>
                </div>
                <p className="text-xl font-extrabold tracking-tight mt-1 font-mono text-slate-900">
                  {project.requests_used_today} <span className="text-xs text-slate-400 font-medium">/ {totalBudget}</span>
                </p>
                {/* Budget Progress Bar */}
                <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                    style={{ width: `${budgetPercentage}%` }}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </div>

        <div className="px-5 py-3.5 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
          <span className="flex items-center gap-1.5 text-slate-500">
            <Clock className="size-3.5 text-slate-400" />
            <span>Last Ingested</span>
          </span>
          <span className="font-semibold text-slate-900">
            {formatRelativeTime(project.last_successful_ingest_at)}
          </span>
        </div>
      </Card>
    </Link>
  );
}

"use client";

import { useState, useMemo } from "react";
import {
  Search,
  Layers,
  Zap,
  Activity,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { type Project } from "@/lib/api-client";
import { AddProjectDialog } from "@/components/AddProjectDialog";
import { ProjectCard } from "@/components/ProjectCard";

type ProjectsClientShellProps = {
  initialProjects?: Project[];
};

export function ProjectsClientShell({ initialProjects = [] }: ProjectsClientShellProps) {
  const [projectsList, setProjectsList] = useState<Project[]>(initialProjects);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedHealth, setSelectedHealth] = useState<string>("all");

  function handleProjectAdded(newProj: Project) {
    setProjectsList((prev) => [newProj, ...prev]);
  }

  // Filter projects by search and health filter
  const filteredProjects = useMemo(() => {
    return projectsList.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.clarity_project_id.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesHealth =
        selectedHealth === "all" || p.ingestion_status === selectedHealth;
      return matchesSearch && matchesHealth;
    });
  }, [projectsList, searchQuery, selectedHealth]);

  // Metric Summary Calculations
  const totalOpenIssues = projectsList.reduce((acc, p) => acc + p.open_issue_count, 0);
  const totalBudgetUsed = projectsList.reduce((acc, p) => acc + p.requests_used_today, 0);
  const totalBudgetRemaining = projectsList.reduce((acc, p) => acc + p.requests_remaining_today, 0);
  const healthyCount = projectsList.filter((p) => p.ingestion_status === "healthy").length;

  return (
    <div className="space-y-8">
      {/* SaaS Dashboard Hero Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
            <Activity className="size-3.5 text-emerald-600" />
            <span>Continuous Background Processing</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Monitored Projects
          </h1>
          <p className="text-xs font-medium text-slate-500 mt-1">
            Real-time behavioral friction analytics & automated AI root-cause diagnostic pipeline.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <AddProjectDialog onProjectAdded={handleProjectAdded} />
        </div>
      </div>

      {/* Top Hero Summary Metric Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryMetricCard
          icon={<Layers className="size-4 text-slate-700" />}
          label="Total Monitored Projects"
          value={String(projectsList.length)}
          subtitle="Auto-enrolled in scheduler"
        />
        <SummaryMetricCard
          icon={<AlertTriangle className="size-4 text-amber-600" />}
          label="Total Open Friction Issues"
          value={String(totalOpenIssues)}
          subtitle="Across all project pages"
          highlight={totalOpenIssues > 0}
        />
        <SummaryMetricCard
          icon={<Zap className="size-4 text-emerald-600" />}
          label="Clarity Budget Used Today"
          value={`${totalBudgetUsed} / ${totalBudgetUsed + totalBudgetRemaining}`}
          subtitle="Hard cap: 10 calls / project"
        />
        <SummaryMetricCard
          icon={<CheckCircle2 className="size-4 text-emerald-600" />}
          label="Ingestion Health Status"
          value={`${healthyCount} / ${projectsList.length} Healthy`}
          subtitle="100% automated lifecycle"
        />
      </div>

      {/* Search & Filter Control Toolbar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
          <input
            type="text"
            placeholder="Filter projects by name or Clarity ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs font-medium text-slate-900 bg-slate-50/80 border border-slate-200/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-all placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2">
            Status:
          </span>
          <FilterPill
            label="All"
            active={selectedHealth === "all"}
            onClick={() => setSelectedHealth("all")}
          />
          <FilterPill
            label="Healthy"
            active={selectedHealth === "healthy"}
            onClick={() => setSelectedHealth("healthy")}
          />
          <FilterPill
            label="Degraded"
            active={selectedHealth === "degraded"}
            onClick={() => setSelectedHealth("degraded")}
          />
          <FilterPill
            label="Failing"
            active={selectedHealth === "failing"}
            onClick={() => setSelectedHealth("failing")}
          />
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center space-y-3">
          <div className="size-10 rounded-xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
            <Layers className="size-5" />
          </div>
          <p className="text-sm font-bold text-slate-900">No projects found</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {searchQuery
              ? `No projects match "${searchQuery}". Try adjusting your search query.`
              : "Register your first Microsoft Clarity project to activate continuous background QA monitoring."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}

function SummaryMetricCard({
  icon,
  label,
  value,
  subtitle,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  subtitle: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-2xs space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          {label}
        </span>
        <div className="size-8 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
          {icon}
        </div>
      </div>
      <p
        className={`text-2xl font-extrabold tracking-tight font-mono ${
          highlight ? "text-amber-600" : "text-slate-900"
        }`}
      >
        {value}
      </p>
      <p className="text-[11px] font-semibold text-slate-400">{subtitle}</p>
    </div>
  );
}

function FilterPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
        active
          ? "bg-slate-900 text-white shadow-2xs"
          : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
      }`}
    >
      {label}
    </button>
  );
}

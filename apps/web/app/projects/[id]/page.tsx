import { type Metadata } from "next";
import Link from "next/link";
import { MOCK_PROJECTS } from "@/lib/mock-data";
import { IssueTable } from "@/components/IssueTable";
import { HealthStatusBadge } from "@/components/SeverityBadge";
import { notFound } from "next/navigation";

type Params = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const project = MOCK_PROJECTS.find((p) => p.id === Number(id));
  return {
    title: project
      ? `${project.name} — Issues — Clarity QA`
      : "Project — Clarity QA",
    description: "Paginated list of QA issues for this project.",
  };
}

export default async function ProjectIssueListPage({ params }: Params) {
  const { id } = await params;
  const projectId = Number(id);

  // TODO: Replace with real API call:
  // const project = await api.projects.status(projectId);
  const project = MOCK_PROJECTS.find((p) => p.id === projectId);
  if (!project) notFound();

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <nav className="text-xs text-muted-foreground mb-1">
            <Link href="/" className="hover:text-foreground transition-colors">
              Projects
            </Link>
            {" / "}
            <span className="text-foreground">{project.name}</span>
          </nav>
          <h1 className="text-xl font-semibold text-foreground">{project.name}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {project.clarity_project_id}
          </p>
        </div>
        <HealthStatusBadge status={project.ingestion_status} />
      </div>

      {/* Issue table — client component for infinite scroll + filter interactivity */}
      <IssueTable projectId={projectId} />
    </div>
  );
}

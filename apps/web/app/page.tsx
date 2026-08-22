import { type Metadata } from "next";
import { MOCK_PROJECTS } from "@/lib/mock-data";
import { ProjectsClientShell } from "@/components/ProjectsClientShell";

export const metadata: Metadata = {
  title: "Projects — Clarity QA Dashboard",
  description: "Monitor QA health and behavioral analytics across all your Clarity projects.",
};

export default function ProjectsPage() {
  const projects = MOCK_PROJECTS;

  return <ProjectsClientShell initialProjects={projects} />;
}

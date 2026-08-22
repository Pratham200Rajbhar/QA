"use client";

import { useState } from "react";
import { Plus, FolderPlus, ShieldCheck } from "lucide-react";
import { type Project, type ProjectCreate, api, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type AddProjectDialogProps = {
  onProjectAdded: (project: Project) => void;
};

export function AddProjectDialog({ onProjectAdded }: AddProjectDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectCreate>({
    clarity_project_id: "",
    name: "",
    clarity_token: "",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const project = await api.projects.create(form);
      onProjectAdded(project);
      setOpen(false);
      setForm({ clarity_project_id: "", name: "", clarity_token: "" });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        id="add-project-trigger"
        render={
          <Button size="sm" className="bg-neutral-900 text-white hover:bg-neutral-800 font-semibold shadow-xs transition-all gap-1.5 cursor-pointer">
            <Plus className="size-4 stroke-[2.5]" />
            <span>Add project</span>
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md bg-white border border-neutral-200 p-6 shadow-lg rounded-xl">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-lg font-bold text-neutral-900 flex items-center gap-2">
            <FolderPlus className="size-5 text-neutral-700" />
            <span>Add Clarity Project</span>
          </DialogTitle>
          <p className="text-xs text-neutral-500">
            Connect a Microsoft Clarity project to enable automated background monitoring.
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-3">
          <div className="space-y-1.5">
            <label htmlFor="project-name" className="text-xs font-semibold text-neutral-700 uppercase tracking-wider">
              Project name
            </label>
            <Input
              id="project-name"
              placeholder="e.g. Marketing Dashboard"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
              disabled={loading}
              className="h-9 text-sm rounded-lg border-neutral-200 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="clarity-project-id" className="text-xs font-semibold text-neutral-700 uppercase tracking-wider">
              Clarity project ID
            </label>
            <Input
              id="clarity-project-id"
              placeholder="e.g. abc123xyz"
              value={form.clarity_project_id}
              onChange={(e) =>
                setForm((f) => ({ ...f, clarity_project_id: e.target.value }))
              }
              required
              disabled={loading}
              className="h-9 text-sm font-mono rounded-lg border-neutral-200 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="clarity-token" className="text-xs font-semibold text-neutral-700 uppercase tracking-wider">
              Clarity API Bearer token
            </label>
            <Input
              id="clarity-token"
              type="password"
              placeholder="Bearer token from Clarity settings"
              value={form.clarity_token}
              onChange={(e) =>
                setForm((f) => ({ ...f, clarity_token: e.target.value }))
              }
              required
              disabled={loading}
              className="h-9 text-sm font-mono rounded-lg border-neutral-200 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900"
            />
            <p className="text-[11px] text-neutral-500 flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
              <span>Token encrypted at rest. Never shown in plain text.</span>
            </p>
          </div>
          {error && (
            <p className="text-xs font-semibold text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-200" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={loading}
              className="text-xs font-semibold border-neutral-200 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={loading} id="add-project-submit" className="bg-neutral-900 text-white hover:bg-neutral-800 font-semibold text-xs cursor-pointer">
              {loading ? "Enrolling project…" : "Add project"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

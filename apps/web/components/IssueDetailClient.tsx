"use client";

import { useState } from "react";
import { type IssueDetail, type Suggestion, ApiError } from "@/lib/api-client";
import { IssueStatusBadge } from "@/components/SeverityBadge";
import { SuggestionPanel } from "@/components/SuggestionPanel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

type IssueDetailClientProps = {
  issue: IssueDetail;
};

const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "investigating", label: "Investigating" },
  { value: "resolved", label: "Resolved" },
  { value: "ignored", label: "Ignored" },
] as const;

/**
 * Handles the interactive parts of the issue detail page:
 * - Status update control
 * - Gemini suggestion panel with regenerate
 * - Status history log
 */
export function IssueDetailClient({ issue }: IssueDetailClientProps) {
  const [currentStatus, setCurrentStatus] = useState(issue.status);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [suggestion, setSuggestion] = useState<Suggestion | null>(issue.suggestion);
  const [regenerating, setRegenerating] = useState(false);

  async function handleStatusChange(newStatus: string | null) {
    if (!newStatus || newStatus === currentStatus) return;
    setStatusUpdating(true);
    setStatusError(null);
    try {
      // TODO: Replace mock with real API:
      // await api.issues.patch(issue.id, { status: newStatus });
      setCurrentStatus(newStatus as typeof currentStatus);
    } catch (err) {
      if (err instanceof ApiError) {
        setStatusError(err.detail);
      } else {
        setStatusError("Failed to update status.");
      }
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handleRegenerate() {
    setRegenerating(true);
    try {
      // TODO: Replace mock with real API:
      // const newSuggestion = await api.issues.regenerateSuggestion(issue.id);
      // setSuggestion(newSuggestion);

      // Mock: simulate a delay
      await new Promise((r) => setTimeout(r, 1500));
      setSuggestion(issue.suggestion); // re-use mock
    } catch {
      // Error is handled in SuggestionPanel
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <Separator className="bg-neutral-200/80" />

      {/* Status control card */}
      <div className="rounded-xl border border-neutral-200/90 bg-white p-4 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-neutral-900 uppercase tracking-wider">Issue Status</p>
          <p className="text-xs text-neutral-500">
            Update to reflect investigation or resolution state across your team.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <IssueStatusBadge
            status={currentStatus as "open" | "investigating" | "resolved" | "ignored"}
          />
          <Select
            value={currentStatus}
            onValueChange={handleStatusChange}
            disabled={statusUpdating}
          >
            <SelectTrigger id="issue-status-select" className="h-9 w-40 text-xs font-semibold bg-neutral-50 border-neutral-200">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-white border-neutral-200">
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs font-semibold">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {statusError && (
        <p className="text-xs font-semibold text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-200" role="alert">
          {statusError}
        </p>
      )}

      {/* AI suggestion panel */}
      <div className="space-y-2">
        <SuggestionPanel
          suggestion={suggestion}
          severity={issue.severity}
          onRegenerate={handleRegenerate}
          regenerating={regenerating}
        />
      </div>

      {/* Status history log */}
      {issue.status_history.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">Status History Log</h2>
          <div className="rounded-xl border border-neutral-200/90 bg-white divide-y divide-neutral-100 overflow-hidden shadow-2xs">
            {issue.status_history.map((entry) => (
              <div key={entry.id} className="flex items-center gap-3 px-4 py-3 text-xs">
                <span className="font-mono text-neutral-500">
                  {new Date(entry.transitioned_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
                <span className="font-semibold text-neutral-900">
                  {entry.from_status ?? "Initial"} → {entry.to_status}
                </span>
                {entry.note && (
                  <span className="text-neutral-500 ml-auto truncate max-w-xs font-medium">
                    {entry.note}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

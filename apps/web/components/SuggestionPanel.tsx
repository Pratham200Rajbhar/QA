import { Sparkles, AlertCircle, RefreshCw } from "lucide-react";
import { type Suggestion } from "@/lib/api-client";
import { Skeleton } from "@/components/ui/skeleton";

type SuggestionPanelProps = {
  suggestion: Suggestion | null;
  severity: "low" | "medium" | "high";
  onRegenerate: () => void;
  regenerating: boolean;
};

export function SuggestionPanel({
  suggestion,
  severity,
  onRegenerate,
  regenerating,
}: SuggestionPanelProps) {
  const canRegenerate = severity !== "low";

  if (severity === "low") {
    return (
      <div className="rounded-xl border border-neutral-200 bg-neutral-50/50 p-4 text-xs font-medium text-neutral-500">
        AI suggestions are only automatically generated for medium and high severity issues.
      </div>
    );
  }

  if (!suggestion || suggestion.status === "pending") {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 shadow-2xs">
        <div className="flex items-center gap-2 text-xs font-bold text-neutral-900 uppercase tracking-wider">
          <Sparkles className="size-4 text-amber-500 animate-spin" />
          <span>Automated AI Root Cause Diagnosis</span>
        </div>
        <div className="space-y-2 pt-1">
          <Skeleton className="h-4 w-full rounded" />
          <Skeleton className="h-4 w-3/4 rounded" />
          <Skeleton className="h-4 w-5/6 rounded" />
        </div>
        <p className="text-xs text-neutral-500 font-medium">Analyzing behavioral signals & generating root cause diagnosis...</p>
      </div>
    );
  }

  if (suggestion.status === "failed") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50/40 p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-red-700 uppercase tracking-wider">
          <AlertCircle className="size-4 text-red-600" />
          <span>Diagnosis Failed</span>
        </div>
        <p className="text-xs font-medium text-red-700">
          Failed to generate fix recommendation. Please try regenerating.
        </p>
        {canRegenerate && (
          <RegenerateButton onClick={onRegenerate} loading={regenerating} />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-200/90 bg-white shadow-2xs overflow-hidden">
      <div className="px-5 py-3.5 bg-neutral-50/80 border-b border-neutral-200/80 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-bold text-neutral-900 uppercase tracking-wider">
          <Sparkles className="size-4 text-amber-500 fill-amber-400" />
          <span>Automated AI Root Cause Diagnosis</span>
        </div>
        {canRegenerate && (
          <RegenerateButton onClick={onRegenerate} loading={regenerating} compact />
        )}
      </div>
      <div className="p-5 space-y-4">
        <Section title="Diagnosed Root Cause" content={suggestion.root_cause} badgeColor="bg-amber-50 text-amber-800 border-amber-200" />
        <Section title="Recommended Fix Action" content={suggestion.fix_suggestion} badgeColor="bg-emerald-50 text-emerald-800 border-emerald-200" />
      </div>
    </div>
  );
}

function Section({ title, content, badgeColor }: { title: string; content: string | null; badgeColor: string }) {
  return (
    <div className="space-y-1.5 bg-neutral-50/40 p-3.5 rounded-lg border border-neutral-100">
      <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded border ${badgeColor}`}>
        {title}
      </span>
      <p className="text-xs font-medium text-neutral-800 leading-relaxed pt-0.5">
        {content ?? "—"}
      </p>
    </div>
  );
}

function RegenerateButton({
  onClick,
  loading,
  compact = false,
}: {
  onClick: () => void;
  loading: boolean;
  compact?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      id="regenerate-suggestion"
      className={`inline-flex items-center gap-1.5 text-xs font-bold text-neutral-700 hover:text-neutral-950 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer ${
        compact ? "" : "mt-2 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white"
      }`}
    >
      <RefreshCw className={`size-3.5 ${loading ? "animate-spin text-neutral-900" : ""}`} />
      <span>{loading ? "Regenerating..." : "Regenerate Analysis"}</span>
    </button>
  );
}

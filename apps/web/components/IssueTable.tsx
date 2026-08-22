"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { type Issue } from "@/lib/api-client";
import { MOCK_ISSUES } from "@/lib/mock-data";
import { SeverityBadge, IssueStatusBadge } from "@/components/SeverityBadge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

const PAGE_SIZE = 25;

type IssueTableProps = {
  projectId: number;
};

type Filters = {
  severity: "" | "low" | "medium" | "high";
  status: "" | "open" | "investigating" | "resolved" | "ignored";
  since: string;
  until: string;
};

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatRate(rate: number) {
  return `${(rate * 100).toFixed(1)}%`;
}

export function IssueTable({ projectId }: IssueTableProps) {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({
    severity: "",
    status: "open",
    since: "",
    until: "",
  });

  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchIssues = useCallback(
    async (targetFilters: Filters, newOffset: number, append: boolean) => {
      // Mock: filter locally
      let filtered = MOCK_ISSUES.filter((i) => i.project_id === projectId);
      if (targetFilters.severity) filtered = filtered.filter((i) => i.severity === targetFilters.severity);
      if (targetFilters.status) filtered = filtered.filter((i) => i.status === targetFilters.status);

      const page = filtered.slice(newOffset, newOffset + PAGE_SIZE);
      const more = newOffset + page.length < filtered.length;

      if (append) {
        setIssues((prev) => [...prev, ...page]);
      } else {
        setIssues(page);
      }
      setHasMore(more);
      setOffset(newOffset + page.length);
    },
    [projectId]
  );

  // Refetch on filter change
  useEffect(() => {
    let isCancelled = false;
    async function loadInitial() {
      setError(null);
      setOffset(0);
      try {
        await fetchIssues(filters, 0, false);
      } catch {
        if (!isCancelled) setError("Failed to load issues.");
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      isCancelled = true;
    };
  }, [filters, fetchIssues]);

  // Infinite scroll — trigger on scroll near bottom
  useEffect(() => {
    if (!bottomRef.current || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore) {
          setLoadingMore(true);
          fetchIssues(filters, offset, true).finally(() => setLoadingMore(false));
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(bottomRef.current);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, offset, filters, fetchIssues]);

  return (
    <div className="space-y-4">
      {/* Filters bar */}
      <div className="flex flex-wrap gap-3 items-center bg-white p-3 rounded-xl border border-neutral-200/90 shadow-2xs">
        <FilterSelect
          id="severity-filter"
          value={filters.severity}
          onValueChange={(v) => setFilters((f) => ({ ...f, severity: v as Filters["severity"] }))}
          placeholder="All severities"
          options={[
            { value: "high", label: "High Severity" },
            { value: "medium", label: "Medium Severity" },
            { value: "low", label: "Low Severity" },
          ]}
        />
        <FilterSelect
          id="status-filter"
          value={filters.status}
          onValueChange={(v) => setFilters((f) => ({ ...f, status: v as Filters["status"] }))}
          placeholder="All statuses"
          options={[
            { value: "open", label: "Open Issues" },
            { value: "investigating", label: "Investigating" },
            { value: "resolved", label: "Resolved" },
            { value: "ignored", label: "Ignored" },
          ]}
        />
        <div className="flex items-center gap-2 ml-auto text-xs text-neutral-500 font-medium">
          <span>Date:</span>
          <input
            id="since-filter"
            type="date"
            value={filters.since}
            onChange={(e) => setFilters((f) => ({ ...f, since: e.target.value }))}
            className="h-8 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-xs text-neutral-800 focus:outline-none focus:ring-1 focus:ring-neutral-900"
          />
          <span>to</span>
          <input
            id="until-filter"
            type="date"
            value={filters.until}
            onChange={(e) => setFilters((f) => ({ ...f, until: e.target.value }))}
            className="h-8 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-xs text-neutral-800 focus:outline-none focus:ring-1 focus:ring-neutral-900"
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <p className="text-sm font-medium text-red-600 py-8 text-center bg-white rounded-xl border border-neutral-200">{error}</p>
      ) : issues.length === 0 ? (
        <div className="bg-white rounded-xl border border-neutral-200/90 p-12 text-center space-y-1">
          <p className="text-sm font-semibold text-neutral-900">No issues found</p>
          <p className="text-xs text-neutral-500">There are no friction issues matching your current filter criteria.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-neutral-200/90 bg-white overflow-hidden shadow-2xs">
          <Table>
            <TableHeader>
              <TableRow className="bg-neutral-50/80 hover:bg-neutral-50/80 border-b border-neutral-200/80">
                <TableHead className="w-[38%] text-xs font-bold text-neutral-700 uppercase tracking-wider">Page URL & Issue</TableHead>
                <TableHead className="text-xs font-bold text-neutral-700 uppercase tracking-wider">Severity</TableHead>
                <TableHead className="text-xs font-bold text-neutral-700 uppercase tracking-wider">Status</TableHead>
                <TableHead className="hidden md:table-cell text-xs font-bold text-neutral-700 uppercase tracking-wider">Sessions</TableHead>
                <TableHead className="hidden lg:table-cell text-xs font-bold text-neutral-700 uppercase tracking-wider">Script Err</TableHead>
                <TableHead className="hidden lg:table-cell text-xs font-bold text-neutral-700 uppercase tracking-wider">Rage Click</TableHead>
                <TableHead className="hidden md:table-cell text-xs font-bold text-neutral-700 uppercase tracking-wider text-right pr-6">Last Seen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {issues.map((issue) => (
                <TableRow key={issue.id} className="group hover:bg-neutral-50/60 transition-colors border-b border-neutral-100 last:border-0">
                  <TableCell className="py-3.5">
                    <Link
                      href={`/projects/${projectId}/issues/${issue.id}`}
                      className="text-sm font-semibold text-neutral-900 hover:text-neutral-950 hover:underline underline-offset-3 block truncate max-w-sm tracking-tight"
                      title={issue.page_url}
                    >
                      {issue.page_url.replace(/^https?:\/\/[^/]+/, "")}
                    </Link>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[11px] font-mono text-neutral-500 uppercase tracking-wider">
                        {issue.issue_type.replace(/_/g, " ")}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3.5">
                    <SeverityBadge level={issue.severity} />
                  </TableCell>
                  <TableCell className="py-3.5">
                    <IssueStatusBadge status={issue.status as "open" | "investigating" | "resolved" | "ignored"} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell py-3.5 text-xs font-mono font-medium text-neutral-700">
                    {issue.session_count.toLocaleString()}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell py-3.5 text-xs font-mono font-medium text-neutral-700">
                    <span className={issue.script_error_rate > 0.1 ? "text-red-600 font-bold" : ""}>
                      {formatRate(issue.script_error_rate)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell py-3.5 text-xs font-mono font-medium text-neutral-700">
                    <span className={issue.rage_click_rate > 0.1 ? "text-amber-600 font-bold" : ""}>
                      {formatRate(issue.rage_click_rate)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell py-3.5 text-xs font-medium text-neutral-500 text-right pr-6">
                    {formatDate(issue.last_seen)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Infinite scroll sentinel */}
      <div ref={bottomRef} />
      {loadingMore && (
        <div className="flex justify-center py-4">
          <span className="text-xs font-semibold text-neutral-500 animate-pulse">Loading additional issues…</span>
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  id,
  value,
  onValueChange,
  placeholder,
  options,
}: {
  id: string;
  value: string;
  onValueChange: (v: string) => void;
  placeholder: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Select
      value={value || "__all__"}
      onValueChange={(v: string | null) =>
        onValueChange((!v || v === "__all__") ? "" : v)
      }
    >
      <SelectTrigger id={id} className="h-9 w-40 text-sm">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all__">{placeholder}</SelectItem>
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function TableSkeleton() {
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="divide-y divide-border">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-4 w-14 hidden md:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

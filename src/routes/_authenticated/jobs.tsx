import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/jobs")({
  head: () => ({ meta: [{ title: "Jobs · BidReview" }] }),
  component: JobsPage,
});

function JobsPage() {
  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("all");

  const { data, isLoading } = useQuery({
    queryKey: ["jobs-list"],
    queryFn: async () => {
      const { data: jobs } = await supabase
        .from("jobs")
        .select(
          "id, job_title, upwork_url, job_type, hourly_rate, fixed_budget, status, slack_channel_id, slack_message_ts, created_at, users:posted_by_user_id(display_name)",
        )
        .order("created_at", { ascending: false })
        .limit(500);
      const { data: votes } = await supabase.from("votes").select("job_id, vote_type");
      const voteMap = new Map<string, { agree: number; disagree: number }>();
      for (const v of votes ?? []) {
        const cur = voteMap.get(v.job_id) ?? { agree: 0, disagree: 0 };
        if (v.vote_type === "agree") cur.agree++;
        else cur.disagree++;
        voteMap.set(v.job_id, cur);
      }
      return (jobs ?? []).map((j) => ({ ...j, ...(voteMap.get(j.id) ?? { agree: 0, disagree: 0 }) }));
    },
  });

  const filtered = useMemo(() => {
    const ql = q.toLowerCase();
    return (data ?? []).filter((j: any) => {
      if (type !== "all" && j.job_type !== type) return false;
      if (!ql) return true;
      return (
        j.job_title.toLowerCase().includes(ql) ||
        j.upwork_url.toLowerCase().includes(ql) ||
        (j.users?.display_name ?? "").toLowerCase().includes(ql)
      );
    });
  }, [data, q, type]);

  return (
    <div>
      <PageHeader title="Jobs" description="All submitted Upwork opportunities." />
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title, URL, or poster…"
              className="pl-9"
            />
          </div>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="hourly">Hourly</SelectItem>
              <SelectItem value="fixed">Fixed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Title</th>
                <th className="px-4 py-3 text-left font-medium">Poster</th>
                <th className="px-4 py-3 text-left font-medium">Type</th>
                <th className="px-4 py-3 text-right font-medium">Rate / Budget</th>
                <th className="px-4 py-3 text-right font-medium">Agree</th>
                <th className="px-4 py-3 text-right font-medium">Disagree</th>
                <th className="px-4 py-3 text-left font-medium">Created</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No jobs match.
                  </td>
                </tr>
              )}
              {filtered.map((j: any) => (
                <tr key={j.id} className="transition hover:bg-accent/30">
                  <td className="px-4 py-3">
                    <Link
                      to="/jobs/$id"
                      params={{ id: j.id }}
                      className="font-medium hover:text-primary"
                    >
                      {j.job_title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {j.users?.display_name ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={j.job_type === "hourly" ? "secondary" : "outline"}>
                      {j.job_type}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular">
                    {j.job_type === "hourly"
                      ? j.hourly_rate
                        ? `$${j.hourly_rate}/hr`
                        : "—"
                      : j.fixed_budget
                      ? `$${j.fixed_budget}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular text-success">
                    {j.agree}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular text-destructive">
                    {j.disagree}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {new Date(j.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <a
                      href={j.upwork_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      Upwork <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

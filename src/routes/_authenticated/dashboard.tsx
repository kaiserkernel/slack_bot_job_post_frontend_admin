import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, StatCard } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Overview · BidReview" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["overview"],
    queryFn: async () => {
      const [jobsRes, votesRes, dupesRes, recentRes, usersRes] = await Promise.all([
        supabase.from("jobs").select("id, hourly_rate, fixed_budget, job_type, posted_by_user_id"),
        supabase.from("votes").select("id, vote_type, voter_user_id"),
        supabase.from("duplicate_attempts").select("id"),
        supabase
          .from("jobs")
          .select("id, job_title, created_at, job_type, hourly_rate, fixed_budget, users:posted_by_user_id(display_name)")
          .order("created_at", { ascending: false })
          .limit(8),
        supabase.from("users").select("id, display_name"),
      ]);

      const jobs = jobsRes.data ?? [];
      const votes = votesRes.data ?? [];
      const dupes = dupesRes.data ?? [];
      const users = usersRes.data ?? [];

      const agree = votes.filter((v) => v.vote_type === "agree").length;
      const disagree = votes.filter((v) => v.vote_type === "disagree").length;
      const hourly = jobs.filter((j) => j.job_type === "hourly" && j.hourly_rate);
      const fixed = jobs.filter((j) => j.job_type === "fixed" && j.fixed_budget);
      const avgHourly = hourly.length
        ? hourly.reduce((a, j) => a + Number(j.hourly_rate ?? 0), 0) / hourly.length
        : 0;
      const avgFixed = fixed.length
        ? fixed.reduce((a, j) => a + Number(j.fixed_budget ?? 0), 0) / fixed.length
        : 0;

      const posterMap = new Map(users.map((u) => [u.id, u.display_name ?? "Unknown"]));
      const posterCount = new Map<string, number>();
      for (const j of jobs)
        posterCount.set(j.posted_by_user_id ?? "?", (posterCount.get(j.posted_by_user_id ?? "?") ?? 0) + 1);
      const topPosters = [...posterCount.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id, n]) => ({ name: posterMap.get(id) ?? "Unknown", count: n }));

      const reviewerCount = new Map<string, number>();
      for (const v of votes)
        reviewerCount.set(v.voter_user_id ?? "?", (reviewerCount.get(v.voter_user_id ?? "?") ?? 0) + 1);
      const topReviewers = [...reviewerCount.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id, n]) => ({ name: posterMap.get(id) ?? "Unknown", count: n }));

      return {
        totalJobs: jobs.length,
        agree,
        disagree,
        noSel: Math.max(0, jobs.length * Math.max(1, users.length) - votes.length),
        dupes: dupes.length,
        avgHourly,
        avgFixed,
        recent: recentRes.data ?? [],
        topPosters,
        topReviewers,
      };
    },
  });

  return (
    <div>
      <PageHeader title="Overview" description="Real-time pulse of the bid review system." />
      <div className="space-y-6 p-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Total jobs" value={isLoading ? "—" : data?.totalJobs ?? 0} />
          <StatCard label="Agree" value={isLoading ? "—" : data?.agree ?? 0} />
          <StatCard label="Disagree" value={isLoading ? "—" : data?.disagree ?? 0} />
          <StatCard label="Duplicates blocked" value={isLoading ? "—" : data?.dupes ?? 0} />
          <StatCard
            label="Avg hourly"
            value={isLoading ? "—" : `$${(data?.avgHourly ?? 0).toFixed(0)}`}
            hint="across hourly jobs"
          />
          <StatCard
            label="Avg fixed"
            value={isLoading ? "—" : `$${(data?.avgFixed ?? 0).toFixed(0)}`}
            hint="across fixed jobs"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-border bg-card">
            <div className="border-b border-border px-5 py-3 text-sm font-medium">Recent jobs</div>
            <div className="divide-y divide-border">
              {(data?.recent ?? []).map((j: any) => (
                <Link
                  key={j.id}
                  to="/jobs/$id"
                  params={{ id: j.id }}
                  className="flex items-center justify-between px-5 py-3 transition hover:bg-accent/40"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{j.job_title}</div>
                    <div className="text-xs text-muted-foreground">
                      {j.users?.display_name ?? "Unknown"} ·{" "}
                      {new Date(j.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={j.job_type === "hourly" ? "secondary" : "outline"}>
                      {j.job_type === "hourly"
                        ? `$${j.hourly_rate}/hr`
                        : `$${j.fixed_budget} fixed`}
                    </Badge>
                  </div>
                </Link>
              ))}
              {!isLoading && (data?.recent.length ?? 0) === 0 && (
                <div className="px-5 py-8 text-center text-sm text-muted-foreground">
                  No jobs yet. Run <code className="rounded bg-muted px-1 font-mono">/bid</code> in Slack.
                </div>
              )}
            </div>
          </div>
          <div className="space-y-6">
            <LeaderCard title="Top posters" rows={data?.topPosters ?? []} />
            <LeaderCard title="Top reviewers" rows={data?.topReviewers ?? []} />
          </div>
        </div>
      </div>
    </div>
  );
}

function LeaderCard({ title, rows }: { title: string; rows: { name: string; count: number }[] }) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-3 text-sm font-medium">{title}</div>
      <div className="divide-y divide-border">
        {rows.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-muted-foreground">No data</div>
        ) : (
          rows.map((r) => (
            <div key={r.name} className="flex items-center justify-between px-5 py-2.5 text-sm">
              <span className="truncate">{r.name}</span>
              <span className="font-mono tabular text-muted-foreground">{r.count}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

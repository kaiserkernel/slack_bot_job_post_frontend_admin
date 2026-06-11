import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, StatCard } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/jobs/$id")({
  head: () => ({ meta: [{ title: "Job · BidReview" }] }),
  component: JobDetail,
});

function JobDetail() {
  const { id } = Route.useParams();
  const { data, isLoading } = useQuery({
    queryKey: ["job", id],
    queryFn: async () => {
      const [{ data: job }, { data: votes }, { data: users }] = await Promise.all([
        supabase
          .from("jobs")
          .select(
            "*, users:posted_by_user_id(display_name, avatar_url, slack_user_id)",
          )
          .eq("id", id)
          .single(),
        supabase
          .from("votes")
          .select("*, voter:voter_user_id(display_name, avatar_url)")
          .eq("job_id", id)
          .order("created_at", { ascending: false }),
        supabase.from("users").select("id").eq("is_active", true),
      ]);
      return { job, votes: votes ?? [], totalMembers: users?.length ?? 0 };
    },
  });

  const job = data?.job;
  const votes = data?.votes ?? [];
  const agree = votes.filter((v: any) => v.vote_type === "agree").length;
  const disagree = votes.filter((v: any) => v.vote_type === "disagree").length;
  const noSel = Math.max(0, (data?.totalMembers ?? 0) - votes.length);

  return (
    <div>
      <PageHeader
        title={isLoading ? "Loading…" : job?.job_title ?? "Job"}
        description={job ? `Posted by ${job.users?.display_name ?? "Unknown"} · ${new Date(job.created_at).toLocaleString()}` : undefined}
        actions={
          <Link to="/jobs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to jobs
          </Link>
        }
      />
      {job && (
        <div className="space-y-6 p-6">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="Agree" value={agree} />
            <StatCard label="Disagree" value={disagree} />
            <StatCard label="No selection" value={noSel} />
            <StatCard
              label={job.job_type === "hourly" ? "Hourly" : "Fixed"}
              value={job.job_type === "hourly" ? `$${job.hourly_rate ?? "—"}/hr` : `$${job.fixed_budget ?? "—"}`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6">
              <div className="mb-4 text-sm font-medium">Job details</div>
              <dl className="grid gap-3 text-sm">
                <Row label="Upwork URL">
                  <a
                    href={job.upwork_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    {job.upwork_url} <ExternalLink className="h-3 w-3" />
                  </a>
                </Row>
                <Row label="Type">
                  <Badge variant={job.job_type === "hourly" ? "secondary" : "outline"}>
                    {job.job_type}
                  </Badge>
                </Row>
                <Row label="Poster notes">
                  <span className="whitespace-pre-wrap text-muted-foreground">
                    {job.poster_note || "—"}
                  </span>
                </Row>
                <Row label="Status">
                  <Badge>{job.status}</Badge>
                </Row>
                {job.slack_channel_id && job.slack_message_ts && (
                  <Row label="Slack message">
                    <a
                      href={`https://slack.com/archives/${job.slack_channel_id}/p${job.slack_message_ts.replace(".", "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Open in Slack <ExternalLink className="h-3 w-3" />
                    </a>
                  </Row>
                )}
              </dl>
            </div>
            <div className="rounded-xl border border-border bg-card">
              <div className="border-b border-border px-5 py-3 text-sm font-medium">Reviewers</div>
              <div className="divide-y divide-border">
                {votes.length === 0 && (
                  <div className="px-5 py-8 text-center text-sm text-muted-foreground">
                    No votes yet.
                  </div>
                )}
                {votes.map((v: any) => (
                  <div key={v.id} className="space-y-1 px-5 py-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{v.voter?.display_name ?? "Unknown"}</span>
                      <Badge variant={v.vote_type === "agree" ? "secondary" : "destructive"}>
                        {v.vote_type}
                      </Badge>
                    </div>
                    {v.note && (
                      <div className="whitespace-pre-wrap text-xs text-muted-foreground">{v.note}</div>
                    )}
                    {(v.suggested_hourly_rate || v.suggested_fixed_budget) && (
                      <div className="font-mono text-xs text-muted-foreground tabular">
                        Suggested:{" "}
                        {v.suggested_hourly_rate ? `$${v.suggested_hourly_rate}/hr` : ""}
                        {v.suggested_fixed_budget ? ` $${v.suggested_fixed_budget} fixed` : ""}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3">
      <dt className="text-xs uppercase tracking-widest text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

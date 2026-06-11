import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/page-shell";

export const Route = createFileRoute("/_authenticated/members")({
  head: () => ({ meta: [{ title: "Members · BidReview" }] }),
  component: MembersPage,
});

function MembersPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["members"],
    queryFn: async () => {
      const [{ data: users }, { data: jobs }, { data: votes }, { data: dupes }] = await Promise.all([
        supabase.from("users").select("*").order("display_name"),
        supabase.from("jobs").select("posted_by_user_id, updated_at"),
        supabase.from("votes").select("voter_user_id, vote_type, updated_at"),
        supabase.from("duplicate_attempts").select("attempted_by_user_id"),
      ]);

      return (users ?? []).map((u) => {
        const posted = (jobs ?? []).filter((j) => j.posted_by_user_id === u.id);
        const reviewerVotes = (votes ?? []).filter((v) => v.voter_user_id === u.id);
        const agree = reviewerVotes.filter((v) => v.vote_type === "agree").length;
        const disagree = reviewerVotes.filter((v) => v.vote_type === "disagree").length;
        const lastActive = [
          ...posted.map((j) => j.updated_at),
          ...reviewerVotes.map((v) => v.updated_at),
        ]
          .filter(Boolean)
          .sort()
          .pop();
        return {
          ...u,
          posted: posted.length,
          votes: reviewerVotes.length,
          agree,
          disagree,
          duplicates: (dupes ?? []).filter((d) => d.attempted_by_user_id === u.id).length,
          lastActive,
        };
      });
    },
  });

  return (
    <div>
      <PageHeader title="Members" description="Slack members tracked by the system." />
      <div className="p-6">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Member</th>
                <th className="px-4 py-3 text-left font-medium">Slack</th>
                <th className="px-4 py-3 text-right font-medium">Posted</th>
                <th className="px-4 py-3 text-right font-medium">Votes</th>
                <th className="px-4 py-3 text-right font-medium">Agree</th>
                <th className="px-4 py-3 text-right font-medium">Disagree</th>
                <th className="px-4 py-3 text-right font-medium">Duplicates</th>
                <th className="px-4 py-3 text-left font-medium">Last active</th>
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
              {!isLoading && (data?.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No members tracked yet.
                  </td>
                </tr>
              )}
              {(data ?? []).map((u: any) => (
                <tr key={u.id} className="transition hover:bg-accent/30">
                  <td className="px-4 py-3 font-medium">{u.display_name ?? u.slack_name ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">@{u.slack_name ?? u.slack_user_id}</td>
                  <td className="px-4 py-3 text-right font-mono tabular">{u.posted}</td>
                  <td className="px-4 py-3 text-right font-mono tabular">{u.votes}</td>
                  <td className="px-4 py-3 text-right font-mono tabular text-success">{u.agree}</td>
                  <td className="px-4 py-3 text-right font-mono tabular text-destructive">{u.disagree}</td>
                  <td className="px-4 py-3 text-right font-mono tabular">{u.duplicates}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {u.lastActive ? new Date(u.lastActive).toLocaleString() : "—"}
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

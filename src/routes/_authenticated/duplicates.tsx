import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/page-shell";

export const Route = createFileRoute("/_authenticated/duplicates")({
  head: () => ({ meta: [{ title: "Duplicates · BidReview" }] }),
  component: DupesPage,
});

function DupesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["duplicates"],
    queryFn: async () => {
      const { data } = await supabase
        .from("duplicate_attempts")
        .select(
          "*, attempted:attempted_by_user_id(display_name), original:original_job_id(id, job_title, posted_by_user_id, users:posted_by_user_id(display_name))",
        )
        .order("created_at", { ascending: false })
        .limit(500);
      return data ?? [];
    },
  });

  return (
    <div>
      <PageHeader
        title="Duplicate attempts"
        description="Submissions blocked because the URL was posted within the duplicate window."
      />
      <div className="p-6">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Attempted title</th>
                <th className="px-4 py-3 text-left font-medium">URL</th>
                <th className="px-4 py-3 text-left font-medium">By</th>
                <th className="px-4 py-3 text-left font-medium">Original</th>
                <th className="px-4 py-3 text-left font-medium">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {!isLoading && (data?.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No duplicate attempts yet.
                  </td>
                </tr>
              )}
              {(data ?? []).map((d: any) => (
                <tr key={d.id} className="transition hover:bg-accent/30">
                  <td className="px-4 py-3">{d.job_title ?? "—"}</td>
                  <td className="px-4 py-3">
                    <a
                      href={d.upwork_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Upwork <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {d.attempted?.display_name ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    {d.original?.id ? (
                      <Link
                        to="/jobs/$id"
                        params={{ id: d.original.id }}
                        className="text-primary hover:underline"
                      >
                        {d.original.job_title} · {d.original.users?.display_name ?? "?"}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {new Date(d.created_at).toLocaleString()}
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

import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Weekly reports · BidReview" }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const [open, setOpen] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["reports"],
    queryFn: async () => {
      const { data } = await supabase
        .from("weekly_reports")
        .select("*")
        .order("week_start", { ascending: false })
        .limit(100);
      return data ?? [];
    },
  });

  return (
    <div>
      <PageHeader title="Weekly reports" description="Historical Monday-morning summaries." />
      <div className="p-6">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Week</th>
                <th className="px-4 py-3 text-left font-medium">Generated</th>
                <th className="px-4 py-3 text-left font-medium">Slack status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {!isLoading && (data?.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No reports yet. Trigger one via the cron endpoint.
                  </td>
                </tr>
              )}
              {(data ?? []).map((r: any) => (
                <>
                  <tr key={r.id} className="transition hover:bg-accent/30">
                    <td className="px-4 py-3 font-medium">
                      {r.week_start} → {r.week_end}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={r.slack_message_ts ? "secondary" : "outline"}>
                        {r.slack_message_ts ? "Posted" : "Not posted"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setOpen(open === r.id ? null : r.id)}
                      >
                        {open === r.id ? "Hide" : "View"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          navigator.clipboard.writeText(r.report_text);
                          toast.success("Copied");
                        }}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                  {open === r.id && (
                    <tr key={r.id + "-body"}>
                      <td colSpan={4} className="bg-background/40 px-4 py-4">
                        <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted-foreground">
                          {r.report_text}
                        </pre>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

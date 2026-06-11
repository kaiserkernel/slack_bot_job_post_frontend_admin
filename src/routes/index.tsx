import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BidReview — Slack Bid Review Console" },
      {
        name: "description",
        content:
          "Admin console for the Slack Upwork bid review system: dashboard, jobs, votes, members, weekly reports.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage:
            "radial-gradient(at 25% 20%, oklch(0.42 0.18 245 / 0.25) 0px, transparent 50%), radial-gradient(at 75% 60%, oklch(0.55 0.16 215 / 0.18) 0px, transparent 50%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center px-6 text-center">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/50 px-3 py-1 text-xs uppercase tracking-widest text-muted-foreground backdrop-blur">
          <Activity className="h-3 w-3 text-primary" />
          Slack Bid Review · Ops Console
        </div>
        <h1 className="text-balance text-5xl font-semibold tracking-tight md:text-7xl">
          Review every <span className="text-primary">Upwork bid</span>
          <br />before the team applies.
        </h1>
        <p className="mt-6 max-w-2xl text-pretty text-base text-muted-foreground md:text-lg">
          Submit jobs via <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">/bid</code> in
          Slack. Track votes, duplicates, posters, and weekly reports from one console.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg">
            <Link to="/dashboard">Open dashboard</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/auth">Sign in</Link>
          </Button>
        </div>
        <div className="mt-24 grid w-full max-w-3xl grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-3">
          {[
            { k: "Duplicate window", v: "7 days" },
            { k: "Weekly report", v: "Mon · 6 AM EST" },
            { k: "Vote upsert", v: "1 per member" },
          ].map((s) => (
            <div key={s.k} className="bg-card p-6 text-left">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">{s.k}</div>
              <div className="mt-1 font-mono text-lg tabular">{s.v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

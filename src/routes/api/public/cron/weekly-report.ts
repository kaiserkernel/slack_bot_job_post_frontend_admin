import { createFileRoute } from "@tanstack/react-router";
import { slackApi } from "@/lib/slack.server";

// Returns Monday 00:00 EST through Sunday 23:59:59 EST of the previous week, in ISO UTC strings.
function previousWeekRange(): { startISO: string; endISO: string; startDate: string; endDate: string } {
  const nowUtc = new Date();
  // Compute "now" in America/New_York to find day-of-week
  const nyNow = new Date(nowUtc.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const day = nyNow.getDay(); // 0=Sun..6=Sat
  // Days since last Monday (this week's Monday)
  const sinceMon = (day + 6) % 7;
  const thisMon = new Date(nyNow);
  thisMon.setHours(0, 0, 0, 0);
  thisMon.setDate(nyNow.getDate() - sinceMon);
  // Previous week Monday and Sunday
  const start = new Date(thisMon);
  start.setDate(thisMon.getDate() - 7);
  const end = new Date(thisMon);
  end.setMilliseconds(-1); // Sunday 23:59:59.999

  // start/end are in NY local clock; treat them as NY time and convert to UTC by appending offset.
  // Simple approach: assume EST/EDT offset via toLocaleString roundtrip.
  const toIsoFromNy = (d: Date) => {
    const tzString = d.toLocaleString("en-US", { timeZone: "America/New_York", hour12: false });
    // tzString isn't directly parseable; use Date.UTC with the parts.
    const parts = d
      .toLocaleString("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
      .match(/(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+):(\d+)/);
    void tzString;
    if (!parts) return d.toISOString();
    const [, mo, da, yr, h, mi, s] = parts;
    // Estimate NY offset by checking diff with UTC
    const asUTC = Date.UTC(+yr, +mo - 1, +da, +h, +mi, +s);
    const offset = asUTC - d.getTime();
    return new Date(d.getTime() - offset).toISOString();
  };

  return {
    startISO: toIsoFromNy(start),
    endISO: toIsoFromNy(end),
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

export const Route = createFileRoute("/api/public/cron/weekly-report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const cronSecret = process.env.CRON_SECRET;
        const botToken = process.env.SLACK_BOT_TOKEN;
        if (cronSecret) {
          const auth = request.headers.get("authorization");
          if (auth !== `Bearer ${cronSecret}`) {
            return new Response("Unauthorized", { status: 401 });
          }
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { startISO, endISO, startDate, endDate } = previousWeekRange();

        const { data: jobs } = await supabaseAdmin
          .from("jobs")
          .select("id, job_title, posted_by_user_id, hourly_rate, fixed_budget, users:posted_by_user_id(display_name)")
          .gte("created_at", startISO)
          .lte("created_at", endISO);

        const { data: votes } = await supabaseAdmin
          .from("votes")
          .select("job_id, voter_user_id, vote_type, voter:voter_user_id(display_name)")
          .gte("created_at", startISO)
          .lte("created_at", endISO);

        const { data: dupes } = await supabaseAdmin
          .from("duplicate_attempts")
          .select("attempted_by_user_id")
          .gte("created_at", startISO)
          .lte("created_at", endISO);

        // Aggregate
        const posterCounts = new Map<string, { name: string; posted: number }>();
        for (const j of jobs ?? []) {
          const name = (j.users as { display_name?: string } | null)?.display_name ?? "Unknown";
          const id = j.posted_by_user_id ?? "unknown";
          const cur = posterCounts.get(id) ?? { name, posted: 0 };
          cur.posted++;
          posterCounts.set(id, cur);
        }

        const reviewerCounts = new Map<string, { name: string; agree: number; disagree: number }>();
        for (const v of votes ?? []) {
          const name = (v.voter as { display_name?: string } | null)?.display_name ?? "Unknown";
          const id = v.voter_user_id ?? "unknown";
          const cur = reviewerCounts.get(id) ?? { name, agree: 0, disagree: 0 };
          if (v.vote_type === "agree") cur.agree++;
          else cur.disagree++;
          reviewerCounts.set(id, cur);
        }

        const totalJobs = jobs?.length ?? 0;
        const topTitles = Object.entries(
          (jobs ?? []).reduce<Record<string, number>>((acc, j) => {
            acc[j.job_title] = (acc[j.job_title] ?? 0) + 1;
            return acc;
          }, {}),
        )
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([t], i) => `${i + 1}. ${t}`)
          .join("\n");

        const fmtDate = (s: string) =>
          new Date(s + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric" });

        const lines: string[] = [];
        lines.push(`*Weekly Bid Report: ${fmtDate(startDate)} – ${fmtDate(endDate)}*`);
        lines.push("");
        lines.push(`*Total jobs posted:* ${totalJobs}`);
        lines.push("");
        lines.push("*Posters*");
        if (posterCounts.size === 0) lines.push("_No jobs posted this week._");
        for (const { name, posted } of posterCounts.values()) {
          lines.push(`• ${name}: ${posted} jobs`);
        }
        lines.push("");
        lines.push("*Reviewers*");
        if (reviewerCounts.size === 0) lines.push("_No votes this week._");
        for (const { name, agree, disagree } of reviewerCounts.values()) {
          const noSel = Math.max(0, totalJobs - agree - disagree);
          lines.push(`• ${name} — Agree: ${agree}, Disagree: ${disagree}, No Selection: ${noSel}`);
        }
        lines.push("");
        lines.push(`*Duplicate submissions blocked:* ${dupes?.length ?? 0}`);
        if (topTitles) {
          lines.push("");
          lines.push("*Top Submitted Jobs*");
          lines.push(topTitles);
        }

        const report_text = lines.join("\n");

        // Post to Slack
        let slack_message_ts: string | null = null;
        const channelId =
          (
            await supabaseAdmin
              .from("settings")
              .select("value")
              .eq("key", "slack_bid_channel_id")
              .maybeSingle()
          ).data?.value ?? process.env.SLACK_BID_CHANNEL_ID;

        if (botToken && channelId) {
          const post = (await slackApi("chat.postMessage", botToken, {
            channel: channelId,
            text: report_text,
          })) as { ok: boolean; ts?: string };
          if (post.ok && post.ts) slack_message_ts = post.ts;
        }

        await supabaseAdmin
          .from("weekly_reports")
          .insert({ week_start: startDate, week_end: endDate, report_text, slack_message_ts });

        return new Response(JSON.stringify({ ok: true, posted: !!slack_message_ts }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});

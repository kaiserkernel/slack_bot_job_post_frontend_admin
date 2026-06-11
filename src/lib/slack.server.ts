// Server-only Slack helpers. Never import outside *.server.ts or handler bodies.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SLACK_API = "https://slack.com/api";

export function verifySlackSignature(
  signingSecret: string,
  timestamp: string | null,
  signature: string | null,
  rawBody: string,
): boolean {
  if (!timestamp || !signature) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 60 * 5) return false;
  const base = `v0:${timestamp}:${rawBody}`;
  const expected = "v0=" + createHmac("sha256", signingSecret).update(base).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function normalizeUpworkUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    let path = u.pathname.replace(/\/+$/, "").toLowerCase();
    return `${u.host.toLowerCase()}${path}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

export async function slackApi(method: string, token: string, body: unknown) {
  const res = await fetch(`${SLACK_API}/${method}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; error?: string; [k: string]: unknown };
  if (!json.ok) {
    console.error(`[slack] ${method} failed:`, json.error, json);
  }
  return json;
}

export function jobBlocks(args: {
  jobId: string;
  jobTitle: string;
  upworkUrl: string;
  posterName: string;
  jobType: "hourly" | "fixed";
  hourlyRate?: number | null;
  fixedBudget?: number | null;
  posterNote?: string | null;
}) {
  const rate =
    args.jobType === "hourly"
      ? `*Proposed Rate:* $${args.hourlyRate ?? "—"}/hr`
      : `*Proposed Budget:* $${args.fixedBudget ?? "—"} Fixed`;

  return [
    { type: "header", text: { type: "plain_text", text: "New Upwork Opportunity" } },
    {
      type: "section",
      fields: [
        { type: "mrkdwn", text: `*Job Title:*\n${args.jobTitle}` },
        { type: "mrkdwn", text: `*Posted By:*\n${args.posterName}` },
      ],
    },
    { type: "section", text: { type: "mrkdwn", text: `*Job URL:*\n<${args.upworkUrl}|Open on Upwork>` } },
    { type: "section", text: { type: "mrkdwn", text: rate } },
    ...(args.posterNote
      ? [{ type: "section" as const, text: { type: "mrkdwn" as const, text: `*Notes:*\n${args.posterNote}` } }]
      : []),
    {
      type: "actions",
      block_id: "vote_actions",
      elements: [
        {
          type: "button",
          action_id: "vote_agree",
          style: "primary",
          text: { type: "plain_text", text: "Agree" },
          value: args.jobId,
        },
        {
          type: "button",
          action_id: "vote_disagree",
          style: "danger",
          text: { type: "plain_text", text: "Disagree" },
          value: args.jobId,
        },
      ],
    },
  ];
}

export function submitJobModal() {
  return {
    type: "modal",
    callback_id: "submit_job",
    title: { type: "plain_text", text: "Submit Upwork Job" },
    submit: { type: "plain_text", text: "Submit" },
    close: { type: "plain_text", text: "Cancel" },
    blocks: [
      {
        type: "input",
        block_id: "job_title",
        label: { type: "plain_text", text: "Job Title" },
        element: { type: "plain_text_input", action_id: "value", max_length: 300 },
      },
      {
        type: "input",
        block_id: "upwork_url",
        label: { type: "plain_text", text: "Upwork Job URL" },
        element: { type: "plain_text_input", action_id: "value" },
      },
      {
        type: "input",
        block_id: "job_type",
        label: { type: "plain_text", text: "Job Type" },
        element: {
          type: "static_select",
          action_id: "value",
          options: [
            { text: { type: "plain_text", text: "Hourly" }, value: "hourly" },
            { text: { type: "plain_text", text: "Fixed Price" }, value: "fixed" },
          ],
        },
      },
      {
        type: "input",
        block_id: "hourly_rate",
        optional: true,
        label: { type: "plain_text", text: "Hourly Rate (USD)" },
        element: { type: "plain_text_input", action_id: "value" },
      },
      {
        type: "input",
        block_id: "fixed_budget",
        optional: true,
        label: { type: "plain_text", text: "Fixed Budget (USD)" },
        element: { type: "plain_text_input", action_id: "value" },
      },
      {
        type: "input",
        block_id: "poster_note",
        optional: true,
        label: { type: "plain_text", text: "Poster Notes" },
        element: { type: "plain_text_input", action_id: "value", multiline: true },
      },
    ],
  };
}

export function reviewModal(jobId: string, voteType: "agree" | "disagree", requireNote: boolean) {
  return {
    type: "modal",
    callback_id: "submit_vote",
    private_metadata: JSON.stringify({ jobId, voteType }),
    title: { type: "plain_text", text: voteType === "agree" ? "Agree" : "Disagree" },
    submit: { type: "plain_text", text: "Submit Review" },
    close: { type: "plain_text", text: "Cancel" },
    blocks: [
      {
        type: "input",
        block_id: "note",
        optional: !requireNote,
        label: { type: "plain_text", text: "Review Note" },
        element: { type: "plain_text_input", action_id: "value", multiline: true },
      },
      {
        type: "input",
        block_id: "suggested_hourly_rate",
        optional: true,
        label: { type: "plain_text", text: "Suggested Hourly Rate (USD)" },
        element: { type: "plain_text_input", action_id: "value" },
      },
      {
        type: "input",
        block_id: "suggested_fixed_budget",
        optional: true,
        label: { type: "plain_text", text: "Suggested Fixed Budget (USD)" },
        element: { type: "plain_text_input", action_id: "value" },
      },
    ],
  };
}

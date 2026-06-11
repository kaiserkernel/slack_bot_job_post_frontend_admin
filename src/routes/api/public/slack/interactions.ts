import { createFileRoute } from "@tanstack/react-router";
import {
  verifySlackSignature,
  slackApi,
  normalizeUpworkUrl,
  jobBlocks,
  reviewModal,
} from "@/lib/slack.server";

type SlackUser = { id: string; username?: string; name?: string };

async function upsertSlackUser(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  slackUser: SlackUser,
  botToken: string,
): Promise<string> {
  // Try lookup first
  const { data: existing } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("slack_user_id", slackUser.id)
    .maybeSingle();
  if (existing?.id) return existing.id as string;

  // Enrich from Slack
  let display_name = slackUser.username ?? slackUser.name ?? slackUser.id;
  let avatar_url: string | null = null;
  let email: string | null = null;
  try {
    const info = (await slackApi("users.info", botToken, { user: slackUser.id })) as {
      ok: boolean;
      user?: {
        profile?: { display_name?: string; real_name?: string; image_192?: string; email?: string };
        real_name?: string;
        name?: string;
      };
    };
    if (info.ok && info.user) {
      display_name =
        info.user.profile?.display_name ||
        info.user.real_name ||
        info.user.profile?.real_name ||
        info.user.name ||
        display_name;
      avatar_url = info.user.profile?.image_192 ?? null;
      email = info.user.profile?.email ?? null;
    }
  } catch (e) {
    console.error("[slack] users.info failed", e);
  }

  const { data: created, error } = await supabaseAdmin
    .from("users")
    .insert({
      slack_user_id: slackUser.id,
      slack_name: slackUser.username ?? slackUser.name ?? slackUser.id,
      display_name,
      avatar_url,
      email,
    })
    .select("id")
    .single();
  if (error) throw error;
  return created.id as string;
}

async function getSetting<T>(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  key: string,
  fallback: T,
): Promise<T> {
  const { data } = await supabaseAdmin.from("settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
}

export const Route = createFileRoute("/api/public/slack/interactions")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const signingSecret = process.env.SLACK_SIGNING_SECRET;
        const botToken = process.env.SLACK_BOT_TOKEN;
        if (!signingSecret || !botToken) {
          return new Response("Slack secrets not configured", { status: 500 });
        }

        const rawBody = await request.text();
        const ts = request.headers.get("x-slack-request-timestamp");
        const sig = request.headers.get("x-slack-signature");
        if (!verifySlackSignature(signingSecret, ts, sig, rawBody)) {
          return new Response("Invalid signature", { status: 401 });
        }

        const params = new URLSearchParams(rawBody);
        const payloadStr = params.get("payload");
        if (!payloadStr) return new Response("Missing payload", { status: 400 });
        // deno-lint-ignore no-explicit-any
        const payload = JSON.parse(payloadStr) as any;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        try {
          // 1) Button click on Agree/Disagree
          if (payload.type === "block_actions") {
            const action = payload.actions?.[0];
            if (!action) return new Response("", { status: 200 });
            const jobId = action.value as string;
            const voteType: "agree" | "disagree" =
              action.action_id === "vote_agree" ? "agree" : "disagree";
            const requireNote = await getSetting<boolean>(
              supabaseAdmin,
              voteType === "agree" ? "require_agree_note" : "require_disagree_note",
              voteType === "disagree",
            );
            await slackApi("views.open", botToken, {
              trigger_id: payload.trigger_id,
              view: reviewModal(jobId, voteType, requireNote),
            });
            return new Response("", { status: 200 });
          }

          // 2) Modal submission
          if (payload.type === "view_submission") {
            const callback = payload.view.callback_id as string;
            const values = payload.view.state.values as Record<
              string,
              Record<string, { value?: string; selected_option?: { value?: string } }>
            >;

            if (callback === "submit_job") {
              const job_title = values.job_title?.value?.value?.trim() ?? "";
              const upwork_url = values.upwork_url?.value?.value?.trim() ?? "";
              const job_type =
                (values.job_type?.value?.selected_option?.value as "hourly" | "fixed") ?? "hourly";
              const hourly_rate = Number(values.hourly_rate?.value?.value) || null;
              const fixed_budget = Number(values.fixed_budget?.value?.value) || null;
              const poster_note = values.poster_note?.value?.value?.trim() || null;

              if (!job_title || !upwork_url) {
                return new Response(
                  JSON.stringify({
                    response_action: "errors",
                    errors: {
                      job_title: !job_title ? "Required" : undefined,
                      upwork_url: !upwork_url ? "Required" : undefined,
                    },
                  }),
                  { status: 200, headers: { "Content-Type": "application/json" } },
                );
              }

              const slackUser: SlackUser = payload.user;
              const posterId = await upsertSlackUser(supabaseAdmin, slackUser, botToken);
              const normalized = normalizeUpworkUrl(upwork_url);

              // Duplicate check
              const windowDays = await getSetting<number>(supabaseAdmin, "duplicate_window_days", 7);
              const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();
              const { data: dup } = await supabaseAdmin
                .from("jobs")
                .select("id, posted_by_user_id, created_at, users:posted_by_user_id(display_name)")
                .eq("normalized_job_key", normalized)
                .gte("created_at", cutoff)
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();

              if (dup) {
                await supabaseAdmin.from("duplicate_attempts").insert({
                  job_title,
                  upwork_url,
                  normalized_job_key: normalized,
                  attempted_by_user_id: posterId,
                  original_job_id: dup.id,
                });
                const origName = (dup.users as { display_name?: string } | null)?.display_name ?? "someone";
                const origDate = new Date(dup.created_at).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                });
                // Ephemeral DM via response: post chat to user
                await slackApi("chat.postEphemeral", botToken, {
                  channel: payload.user.id,
                  user: payload.user.id,
                  text: `:warning: This job was already posted by ${origName} on ${origDate}.`,
                });
                return new Response(
                  JSON.stringify({
                    response_action: "errors",
                    errors: {
                      upwork_url: `Already posted by ${origName} on ${origDate}.`,
                    },
                  }),
                  { status: 200, headers: { "Content-Type": "application/json" } },
                );
              }

              const channelId = await getSetting<string>(
                supabaseAdmin,
                "slack_bid_channel_id",
                process.env.SLACK_BID_CHANNEL_ID ?? "",
              );
              const finalChannel = channelId || process.env.SLACK_BID_CHANNEL_ID || "";

              const { data: job, error } = await supabaseAdmin
                .from("jobs")
                .insert({
                  job_title,
                  upwork_url,
                  normalized_job_key: normalized,
                  posted_by_user_id: posterId,
                  job_type,
                  hourly_rate,
                  fixed_budget,
                  poster_note,
                  slack_channel_id: finalChannel,
                })
                .select()
                .single();
              if (error) throw error;

              if (finalChannel) {
                const posterName =
                  (
                    await supabaseAdmin
                      .from("users")
                      .select("display_name")
                      .eq("id", posterId)
                      .maybeSingle()
                  ).data?.display_name ?? "Unknown";
                const post = (await slackApi("chat.postMessage", botToken, {
                  channel: finalChannel,
                  text: `New Upwork Opportunity: ${job_title}`,
                  blocks: jobBlocks({
                    jobId: job.id,
                    jobTitle: job_title,
                    upworkUrl: upwork_url,
                    posterName,
                    jobType: job_type,
                    hourlyRate: hourly_rate,
                    fixedBudget: fixed_budget,
                    posterNote: poster_note,
                  }),
                })) as { ok: boolean; ts?: string; channel?: string };
                if (post.ok && post.ts) {
                  await supabaseAdmin
                    .from("jobs")
                    .update({
                      slack_message_ts: post.ts,
                      slack_channel_id: post.channel ?? finalChannel,
                    })
                    .eq("id", job.id);
                }
              }

              return new Response("", { status: 200 });
            }

            if (callback === "submit_vote") {
              const meta = JSON.parse(payload.view.private_metadata) as {
                jobId: string;
                voteType: "agree" | "disagree";
              };
              const note = values.note?.value?.value?.trim() || null;
              const suggested_hourly_rate = Number(values.suggested_hourly_rate?.value?.value) || null;
              const suggested_fixed_budget = Number(values.suggested_fixed_budget?.value?.value) || null;

              const slackUser: SlackUser = payload.user;
              const voterId = await upsertSlackUser(supabaseAdmin, slackUser, botToken);

              const { error } = await supabaseAdmin
                .from("votes")
                .upsert(
                  {
                    job_id: meta.jobId,
                    voter_user_id: voterId,
                    vote_type: meta.voteType,
                    note,
                    suggested_hourly_rate,
                    suggested_fixed_budget,
                    updated_at: new Date().toISOString(),
                  },
                  { onConflict: "job_id,voter_user_id" },
                );
              if (error) throw error;
              return new Response("", { status: 200 });
            }
          }

          return new Response("", { status: 200 });
        } catch (err) {
          console.error("[slack/interactions] error", err);
          return new Response("Internal error", { status: 500 });
        }
      },
    },
  },
});

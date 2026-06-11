import { createFileRoute } from "@tanstack/react-router";
import {
  verifySlackSignature,
  slackApi,
  submitJobModal,
} from "@/lib/slack.server";

export const Route = createFileRoute("/api/public/slack/commands/bid")({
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
        const trigger_id = params.get("trigger_id");
        if (!trigger_id) return new Response("Missing trigger_id", { status: 400 });

        await slackApi("views.open", botToken, {
          trigger_id,
          view: submitJobModal(),
        });

        return new Response("", { status: 200 });
      },
    },
  },
});

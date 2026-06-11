import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings · BidReview" }] }),
  component: SettingsPage,
});

type SettingMap = Record<string, unknown>;

function SettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data } = await supabase.from("settings").select("*");
      const map: SettingMap = {};
      for (const row of data ?? []) map[row.key] = row.value;
      return map;
    },
  });

  const [form, setForm] = useState<SettingMap>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const update = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    const updates = Object.entries(form).map(([key, value]) =>
      supabase
        .from("settings")
        .upsert({ key, value: value as never }, { onConflict: "key" }),
    );
    const results = await Promise.all(updates);
    setSaving(false);
    const err = results.find((r) => r.error)?.error;
    if (err) toast.error(err.message);
    else {
      toast.success("Settings saved");
      qc.invalidateQueries({ queryKey: ["settings"] });
    }
  };

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Tune the bid review system. Changes apply on the next Slack interaction."
        actions={
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        }
      />
      <div className="grid max-w-3xl gap-6 p-6">
        <Section title="Slack">
          <Field label="Bid channel ID" hint="The Slack channel ID where new opportunities are posted (e.g. C0123ABCD).">
            <Input
              value={(form.slack_bid_channel_id as string) ?? ""}
              onChange={(e) => update("slack_bid_channel_id", e.target.value)}
              placeholder="C0123ABCD"
            />
          </Field>
        </Section>

        <Section title="Duplicate detection">
          <Field label="Duplicate window (days)">
            <Input
              type="number"
              min={1}
              value={Number(form.duplicate_window_days ?? 7)}
              onChange={(e) => update("duplicate_window_days", Number(e.target.value))}
            />
          </Field>
        </Section>

        <Section title="Weekly report">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Day">
              <Select
                value={(form.weekly_report_day as string) ?? "monday"}
                onValueChange={(v) => update("weekly_report_day", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map(
                    (d) => (
                      <SelectItem key={d} value={d}>
                        {d[0].toUpperCase() + d.slice(1)}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Time (HH:MM)">
              <Input
                value={(form.weekly_report_time as string) ?? "06:00"}
                onChange={(e) => update("weekly_report_time", e.target.value)}
              />
            </Field>
            <Field label="Timezone">
              <Input
                value={(form.timezone as string) ?? "America/New_York"}
                onChange={(e) => update("timezone", e.target.value)}
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Schedule is enforced by your external cron caller hitting{" "}
            <code className="rounded bg-muted px-1 font-mono">/api/public/cron/weekly-report</code>.
          </p>
        </Section>

        <Section title="Review notes">
          <ToggleField
            label="Require note when voting Agree"
            value={Boolean(form.require_agree_note)}
            onChange={(v) => update("require_agree_note", v)}
          />
          <ToggleField
            label="Require note when voting Disagree"
            value={Boolean(form.require_disagree_note)}
            onChange={(v) => update("require_disagree_note", v)}
          />
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <h2 className="mb-4 text-sm font-semibold tracking-tight">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ToggleField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-background/40 px-4 py-3">
      <span className="text-sm">{label}</span>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}

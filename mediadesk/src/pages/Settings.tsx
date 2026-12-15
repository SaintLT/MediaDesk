import { useCallback, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { useProfile } from "@/contexts/AuthContext";
import UserManagement from "@/pages/Team";
import { ROLE_LABELS } from "@/types/db";
import { useTheme } from "@/contexts/ThemeContext";
import { Moon, Sun, Monitor } from "lucide-react";

const field =
  "w-full rounded-lg border border-charcoal-600 bg-charcoal-900 px-3 py-2 text-sm text-fog-100 placeholder-zinc-500 focus:border-electric-400 focus:outline-none focus:ring-2 focus:ring-electric-500/30";
const button =
  "rounded-lg bg-electric-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-electric-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 disabled:cursor-not-allowed disabled:opacity-60";
const label = "mb-1 block text-sm font-medium text-fog-300";

const PASSWORD_MIN = 8;

type Notify = (kind: "ok" | "error", text: string) => void;

function friendlyError(err: unknown, fallback: string): string {
  const e = err as { code?: string; message?: string } | null;
  if (e?.code === "23505") return "That name already exists.";
  if (e?.code === "23514") return "Names must be between 2 and 120 characters.";
  return e?.message || fallback;
}

function Card({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-charcoal-700 bg-charcoal-950/90 p-5 shadow-card transition-colors duration-200 sm:p-6">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-fog-500">{title}</h2>
      {description && <p className="mt-1 text-sm text-fog-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  return (
    <Card title="Appearance" description="Choose how MediaDesk looks on this device. Your preference is saved automatically.">
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          { value: "light" as const, label: "Light", description: "Bright, crisp and easy to read", Icon: Sun },
          { value: "dark" as const, label: "Dark", description: "Low-glare workspace for focused work", Icon: Moon },
        ]).map(({ value, label: optionLabel, description, Icon }) => (
          <button key={value} type="button" onClick={() => setTheme(value)}
            aria-pressed={theme === value}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${theme === value ? "border-electric-400 bg-electric-500/10 ring-2 ring-electric-500/15" : "border-charcoal-600 bg-charcoal-900/40 hover:border-zinc-600"}`}>
            <span className={`grid h-10 w-10 place-items-center rounded-xl ${theme === value ? "bg-electric-500 text-white" : "bg-zinc-800 text-fog-300"}`}><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-fog-100">{optionLabel}</span><span className="mt-0.5 block text-xs text-fog-500">{description}</span></span>
            <span className={`h-2.5 w-2.5 rounded-full ${theme === value ? "bg-electric-400" : "bg-zinc-700"}`} />
          </button>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-fog-500"><Monitor className="h-3.5 w-3.5" /> Applies across the whole application.</p>
    </Card>
  );
}

function PasswordCard({ notify }: { notify: Notify }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < PASSWORD_MIN) {
      notify("error", `Your new password must be at least ${PASSWORD_MIN} characters.`);
      return;
    }
    if (password !== confirm) {
      notify("error", "The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirm("");
      notify("ok", "Your password has been changed.");
    } catch (err) {
      notify("error", friendlyError(err, "The password could not be changed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Change password">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="new-password" className={label}>
            New password
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            className={field}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className={label}>
            Confirm new password
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            className={field}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <p className="text-xs text-fog-500">At least {PASSWORD_MIN} characters.</p>
        <button type="submit" className={button} disabled={busy || !password || !confirm}>
          {busy ? "Saving…" : "Change password"}
        </button>
      </form>
    </Card>
  );
}

export default function Settings() {
  const profile = useProfile();
  const isAdmin = profile.role === "administrator";
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const notify = useCallback<Notify>((kind, text) => setMessage({ kind, text }), []);

  return (
    <div className="mx-auto max-w-5xl space-y-6 page-enter">
      <div>
        <p className="eyebrow">Workspace preferences</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fog-100 sm:text-4xl">Settings</h1>
        <p className="mt-1 text-sm text-fog-500">
          {isAdmin
            ? "Manage your account, user access and appearance preferences."
            : "Manage your personal account and appearance preferences."}
        </p>
      </div>

      {message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`rounded-lg border px-3 py-2 text-sm ${
            message.kind === "error"
              ? "border-red-500/30 bg-red-500/10 text-red-300"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          {message.text}
        </p>
      )}

      <Card title="Account">
        <dl className="divide-y divide-charcoal-700 text-sm">
          <div className="flex justify-between gap-4 py-1.5">
            <dt className="text-fog-500">Name</dt>
            <dd className="text-fog-300">{profile.full_name}</dd>
          </div>
          <div className="flex justify-between gap-4 py-1.5">
            <dt className="text-fog-500">Email</dt>
            <dd className="text-fog-300">{profile.email}</dd>
          </div>
          <div className="flex justify-between gap-4 py-1.5">
            <dt className="text-fog-500">Role</dt>
            <dd className="text-fog-300">{ROLE_LABELS[profile.role]}</dd>
          </div>
          <div className="flex justify-between gap-4 py-1.5">
            <dt className="text-fog-500">Department</dt>
            <dd className="text-fog-300">{profile.department?.name ?? "—"}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-fog-500">
          To change your name, role or department, ask an administrator.
        </p>
      </Card>

      <AppearanceCard />
      <PasswordCard notify={notify} />

      {isAdmin && <UserManagement />}
    </div>
  );
}
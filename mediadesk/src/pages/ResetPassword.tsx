import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";

const field = "h-11 w-full rounded-xl border border-charcoal-600 bg-charcoal-900 px-3 text-sm text-fog-100 placeholder:text-fog-700 outline-none transition focus:border-electric-400 focus:ring-2 focus:ring-electric-500/15";
const MIN_PASSWORD = 10;

export default function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session) {
        setHasSession(true);
        setReady(true);
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setHasSession(Boolean(data.session));
      setReady(true);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!hasSession) {
      setError("This reset link is invalid or has expired. Request a new one.");
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(`Your password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await supabase.auth.signOut();
      navigate("/login", { replace: true });
    } catch (err) {
      setError((err as { message?: string })?.message ?? "The password could not be updated. Request a new reset link and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink px-5 py-10 text-fog-100">
      <section className="w-full max-w-md rounded-3xl border border-charcoal-700 bg-charcoal-950 p-6 shadow-card sm:p-9">
        <p className="eyebrow">Secure account recovery</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Set a new password</h1>
        <p className="mt-2 text-sm leading-6 text-fog-500">Choose a strong password you haven’t used before.</p>
        {!ready ? <p className="mt-7 text-sm text-fog-500">Verifying your reset link…</p> : !hasSession ? (
          <div className="mt-7 space-y-3">
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">This reset link is invalid or has expired. Request a new one.</p>
            <Link to="/forgot-password" className="inline-flex text-sm font-medium text-electric-300 hover:text-electric-200">Request another reset link</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-4">
            <div>
              <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium text-fog-300">New password</label>
              <input id="new-password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium text-fog-300">Confirm new password</label>
              <input id="confirm-password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={field} />
            </div>
            <p className="text-xs text-fog-500">At least {MIN_PASSWORD} characters.</p>
            {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
            <button type="submit" disabled={busy || !password || !confirm} className="h-11 w-full rounded-xl bg-electric-500 text-sm font-semibold text-white transition hover:bg-electric-400 disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Updating…" : "Update password"}</button>
          </form>
        )}
        <p className="mt-6 text-sm text-fog-500"><Link to="/login" className="font-medium text-electric-300 hover:text-electric-200">Back to sign in</Link></p>
      </section>
    </main>
  );
}

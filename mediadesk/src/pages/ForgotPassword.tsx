import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";

const field = "h-11 w-full rounded-xl border border-charcoal-600 bg-charcoal-900 px-3 text-sm text-fog-100 placeholder:text-fog-700 outline-none transition focus:border-electric-400 focus:ring-2 focus:ring-electric-500/15";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: `${window.location.origin}/reset-password` }
      );
      if (requestError) throw requestError;
      setMessage("If an account exists for that email address, a secure password reset link has been sent. Check your inbox.");
    } catch (err) {
      setError((err as { message?: string })?.message ?? "Could not send the reset email. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink px-5 py-10 text-fog-100">
      <section className="w-full max-w-md rounded-3xl border border-charcoal-700 bg-charcoal-950 p-6 shadow-card sm:p-9">
        <p className="eyebrow">Account recovery</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Forgot your password?</h1>
        <p className="mt-2 text-sm leading-6 text-fog-500">Enter the email address linked to your MediaDesk account. We’ll send a secure reset link if the account exists.</p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <div>
            <label htmlFor="recovery-email" className="mb-1.5 block text-sm font-medium text-fog-300">Email address</label>
            <input id="recovery-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder="you@allsaintsnairobi.org" />
          </div>
          {message && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{message}</p>}
          {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
          <button type="submit" disabled={busy || !email.trim()} className="h-11 w-full rounded-xl bg-electric-500 text-sm font-semibold text-white transition hover:bg-electric-400 disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Sending…" : "Send reset link"}</button>
        </form>
        <p className="mt-6 text-sm text-fog-500"><Link to="/login" className="font-medium text-electric-300 hover:text-electric-200">Back to sign in</Link></p>
      </section>
    </main>
  );
}

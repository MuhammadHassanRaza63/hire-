"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, saveSession } from "../../lib/api";

const field = "w-full rounded-md border border-mist bg-white px-3 py-2.5 text-ink outline-none focus:border-tide";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", password: "", email: "", company_name: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = mode === "login"
        ? { username: form.username, password: form.password }
        : form;
      const data = await api(`/auth/${mode === "login" ? "login" : "register"}/`, { method: "POST", body, auth: false });
      saveSession(data);
      router.replace("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="hidden flex-col justify-between bg-ink p-12 text-fog lg:flex">
        <span className="font-display text-xl font-semibold">Hire<span className="text-tide-bright">+</span></span>
        <div className="max-w-md">
          <h1 className="font-display text-5xl font-semibold leading-[1.05]">
            The first interview happens while you sleep.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-fog/70">
            Paste the job description, upload a CV, send one link. Your candidate talks to an AI that has read
            their CV, and you wake up to a scored report.
          </p>
        </div>
        <p className="text-sm text-fog/50">Screening calls for hiring teams and recruitment agencies.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <h2 className="font-display text-3xl font-semibold">
            {mode === "login" ? "Sign in" : "Create your account"}
          </h2>

          {mode === "register" && (
            <>
              <label className="block text-sm">Company name
                <input className={`${field} mt-1`} value={form.company_name} onChange={set("company_name")} required />
              </label>
              <label className="block text-sm">Work email
                <input type="email" className={`${field} mt-1`} value={form.email} onChange={set("email")} required />
              </label>
            </>
          )}
          <label className="block text-sm">Username
            <input className={`${field} mt-1`} value={form.username} onChange={set("username")} required autoComplete="username" />
          </label>
          <label className="block text-sm">Password
            <input type="password" className={`${field} mt-1`} value={form.password} onChange={set("password")} required minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"} />
          </label>

          {error && <p role="alert" className="rounded-md bg-brick/10 px-3 py-2 text-sm text-brick">{error}</p>}

          <button disabled={busy} className="w-full rounded-md bg-tide px-4 py-2.5 font-medium text-white hover:bg-tide-dark disabled:opacity-60">
            {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
          </button>

          <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}
            className="w-full text-sm text-slate2 hover:text-ink">
            {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}

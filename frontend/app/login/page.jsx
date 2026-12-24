"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { api, saveSession } from "../../lib/api";
import { Wordmark } from "../../components/Brand";
import Icon from "../../components/Icon";
import Spinner from "../../components/Spinner";

const FEATURES = [
  ["mic", "Natural spoken interviews", "Candidates talk to an AI that has read their CV and the job description."],
  ["target", "Questions that probe the CV", "Every claim and skill gap gets a follow-up, not a generic script."],
  ["chart", "A scored report in minutes", "Technical and communication scores, strengths, gaps and the full transcript."],
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState("login");
  // the landing page's "Get Started" links here with ?mode=register
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "register") setMode("register");
  }, []);
  const [form, setForm] = useState({ username: "", password: "", email: "", company_name: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const isLogin = mode === "login";

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = isLogin ? { username: form.username, password: form.password } : form;
      const data = await api(`/auth/${isLogin ? "login" : "register"}/`, { method: "POST", body, auth: false });
      saveSession(data);
      router.replace("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      {/* ---------- brand panel ---------- */}
      <section className="relative isolate hidden overflow-hidden bg-navy-deep p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Image src="/landing/hero.webp" alt="" fill priority sizes="60vw" className="-z-20 object-cover object-[78%_center]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-deep via-navy-deep/90 to-navy-deep/40" />
        <div className="relative"><Link href="/" aria-label="HirePlus home"><Wordmark mint size="text-2xl" /></Link></div>

        <div className="relative max-w-lg">
          <p className="eyebrow text-mint-bright">AI screening interviews</p>
          <h1 className="mt-4 font-display text-5xl font-bold leading-[1.05] tracking-tight">
            The first interview happens{" "}
            <span className="bg-gradient-to-r from-mint-bright to-[#7ef0c4] bg-clip-text text-transparent">while you sleep.</span>
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-white/75">
            Paste the job description, upload a CV and send one link. Wake up to a scored, evidence-backed report.
          </p>

          <ul className="mt-10 space-y-5">
            {FEATURES.map(([icon, title, body]) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-mint/15 text-mint-bright ring-1 ring-mint/30">
                  <Icon name={icon} className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-white/65">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* spacer keeps the headline vertically centred */}
        <div aria-hidden="true" />
      </section>

      {/* ---------- form ---------- */}
      <section className="backdrop-brand flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[400px] animate-fade-up">
          <div className="mb-8 lg:hidden"><Link href="/" aria-label="HirePlus home"><Wordmark /></Link></div>

          <div className="card card-pad sm:p-8">
            <h2 className="font-display text-3xl font-bold tracking-tight">
              {isLogin ? "Welcome back" : "Create your account"}
            </h2>
            <p className="mt-1.5 text-sm text-slate2">
              {isLogin ? "Sign in to see your interviews and reports." : "Start screening candidates in a few minutes."}
            </p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              {!isLogin && (
                <>
                  <label className="label">Company name
                    <input className="input" value={form.company_name} onChange={set("company_name")} required placeholder="Acme Inc." />
                  </label>
                  <label className="label">Work email
                    <input type="email" className="input" value={form.email} onChange={set("email")} required placeholder="you@company.com" />
                  </label>
                </>
              )}
              <label className="label">Username
                <input className="input" value={form.username} onChange={set("username")} required autoComplete="username" />
              </label>
              <label className="label">Password
                <input type="password" className="input" value={form.password} onChange={set("password")} required minLength={8}
                  autoComplete={isLogin ? "current-password" : "new-password"} />
                {!isLogin && <span className="hint block">At least 8 characters, not a common password.</span>}
              </label>

              {error && <p role="alert" className="alert-error">{error}</p>}

              <button disabled={busy} className="btn-primary w-full py-3">
                {busy ? <Spinner /> : null}
                {busy ? "Please wait..." : isLogin ? "Sign in" : "Create account"}
                {!busy && <Icon name="arrowRight" />}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-slate2">
            {isLogin ? "New to HirePlus?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => { setMode(isLogin ? "register" : "login"); setError(""); }}
              className="font-semibold text-mint-dark hover:text-tide-dark hover:underline">
              {isLogin ? "Create an account" : "Sign in"}
            </button>
          </p>
          <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-slate2/70">
            <Icon name="shield" className="h-3.5 w-3.5" /> CVs are stored privately and never shared.
          </p>
        </div>
      </section>
    </main>
  );
}


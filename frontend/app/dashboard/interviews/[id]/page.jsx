"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Nav from "../../../../components/Nav";
import PageHero from "../../../../components/PageHero";
import ScoreDial, { scoreColor } from "../../../../components/ScoreDial";
import StatusBadge from "../../../../components/StatusBadge";
import { Avatar } from "../../../../components/Brand";
import Icon from "../../../../components/Icon";
import Spinner from "../../../../components/Spinner";
import { api, getToken } from "../../../../lib/api";

const VERDICT = {
  strong_hire: { label: "Strong hire", cls: "bg-pine text-white", note: "Clear evidence across the core skills." },
  hire: { label: "Hire", cls: "bg-[#e9f4ed] text-pine ring-1 ring-inset ring-pine/20", note: "Meets the bar for this role." },
  maybe: { label: "Maybe", cls: "bg-[#fdf3e1] text-[#8a5a00] ring-1 ring-inset ring-signal/30", note: "Mixed signals: worth a second look." },
  no_hire: { label: "No hire", cls: "bg-[#fbecea] text-brick ring-1 ring-inset ring-brick/20", note: "Below the bar for this role." },
};

const fmt = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "-");
const duration = (a, b) => {
  if (!a || !b) return null;
  const m = Math.round((new Date(b) - new Date(a)) / 60000);
  return m < 1 ? "under a minute" : `${m} min`;
};

export default function ReportPage() {
  const { id } = useParams();
  const router = useRouter();
  const [iv, setIv] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [extendHours, setExtendHours] = useState(48);
  const [resend, setResend] = useState(true);

  const load = useCallback(async () => {
    try {
      setIv(await api(`/interviews/${id}/`));
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    if (!getToken()) { router.replace("/login"); return; }
    load();
  }, [load, router]);

  // While the interview is live, or scoring is still running, keep refreshing.
  useEffect(() => {
    if (!iv) return;
    const waiting = iv.status === "live" || (iv.status === "completed" && !iv.evaluation);
    if (!waiting) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [iv, load]);

  async function evaluate() {
    setBusy(true);
    setError("");
    try {
      setIv(await api(`/interviews/${id}/evaluate/`, { method: "POST" }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function extend() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await api(`/interviews/${id}/extend/`, {
        method: "POST",
        body: { hours: Number(extendHours), send_email: resend && !!iv.candidate_email },
      });
      setIv(data);
      let msg = `Link now expires ${fmt(data.expires_at)}.`;
      if (data.emailed) msg += " The link was emailed to the candidate again.";
      else if (data.email_error) msg += ` ${data.email_error}`;
      setNotice(msg);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(iv.interview_url);
      setNotice("Interview link copied.");
    } catch {
      setNotice(iv.interview_url);
    }
  }

  function printReport() {
    // Closed <details> do not print, so expand the transcript first.
    document.querySelectorAll("details").forEach((d) => { d.open = true; });
    window.print();
  }

  if (error && !iv) {
    return (
      <div className="min-h-screen"><Nav />
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <p className="alert-error inline-block">{error}</p>
          <div className="mt-6"><Link href="/dashboard" className="btn-secondary"><Icon name="arrowLeft" /> Back to interviews</Link></div>
        </div>
      </div>
    );
  }
  if (!iv) {
    return (
      <div className="min-h-screen"><Nav />
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-16 text-slate2"><Spinner /> Loading the report...</div>
      </div>
    );
  }

  const ev = iv.evaluation;
  const analysis = iv.analysis || {};
  const plan = iv.plan || [];
  const hasSpeech = (iv.transcript || []).some((t) => t.role === "candidate");
  const verdict = ev ? VERDICT[ev.recommendation] : null;
  const took = duration(iv.started_at, iv.ended_at);

  return (
    <div className="min-h-screen">
      <Nav />
      <PageHero className="max-w-6xl" pad="pb-28 sm:pb-32">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard" className="btn -ml-3 px-3 text-white/75 hover:bg-white/10 hover:text-white"><Icon name="arrowLeft" /> All interviews</Link>
          {ev && (
            <button onClick={printReport} className="btn-primary">
              <Icon name="download" /> Download PDF
            </button>
          )}
        </div>
        <p className="eyebrow mt-4 text-mint-bright">Interview report</p>
      </PageHero>
      <main className="relative mx-auto -mt-20 max-w-6xl px-4 pb-10 sm:-mt-24 sm:px-6 print:mt-0">
        {/* ---------- header ---------- */}
        <header className="card card-pad flex flex-wrap items-center gap-5 shadow-lift">
          <Avatar name={iv.candidate_name} size="h-16 w-16 text-xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl font-semibold tracking-tight">{iv.candidate_name}</h1>
              <StatusBadge interview={iv} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate2">
              <span className="inline-flex items-center gap-1.5"><Icon name="briefcase" className="h-3.5 w-3.5" />{iv.job_title}</span>
              {iv.candidate_email && <span className="inline-flex items-center gap-1.5"><Icon name="mail" className="h-3.5 w-3.5" />{iv.candidate_email}</span>}
              {iv.started_at && <span className="inline-flex items-center gap-1.5"><Icon name="calendar" className="h-3.5 w-3.5" />{fmt(iv.started_at)}</span>}
              {took && <span className="inline-flex items-center gap-1.5"><Icon name="clock" className="h-3.5 w-3.5" />{took}</span>}
            </div>
          </div>
          {verdict && (
            <div className="text-right">
              <span className={`chip px-3.5 py-1.5 text-sm ${verdict.cls}`}>{verdict.label}</span>
              <p className="mt-1.5 text-xs text-slate2">{verdict.note}</p>
            </div>
          )}
        </header>

        {error && <p role="alert" className="alert-error mt-4">{error}</p>}
        {notice && <p role="status" className="alert-ok mt-4 print:hidden">{notice}</p>}

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_340px]">
          {/* ================= main column ================= */}
          <div className="space-y-6">
            {ev ? (
              <>
                <section className="card card-pad">
                  <div className="flex flex-wrap items-center gap-8">
                    <div className="flex gap-6 sm:gap-10">
                      <ScoreDial value={ev.technical_score} label="Technical" />
                      <ScoreDial value={ev.communication_score} label="Communication" />
                    </div>
                    <div className="min-w-[240px] flex-1">
                      <p className="eyebrow">Summary</p>
                      <p className="mt-2 leading-relaxed text-ink/85">{ev.summary}</p>
                    </div>
                  </div>
                </section>

                <div className="grid gap-6 md:grid-cols-2">
                  <Points title="Strengths" items={ev.strengths} tone="pine" icon="check" />
                  <Points title="Weak areas" items={ev.weak_areas} tone="brick" icon="target" />
                </div>

                {ev.topic_breakdown.length > 0 && (
                  <section className="card card-pad">
                    <h2 className="font-display text-lg font-semibold">Scores by topic</h2>
                    <div className="mt-4 space-y-4">
                      {ev.topic_breakdown.map((t, i) => {
                        const pct = Math.max(0, Math.min(10, t.score)) * 10;
                        return (
                          <div key={i}>
                            <div className="flex items-baseline justify-between gap-4">
                              <span className="font-medium">{t.topic}</span>
                              <span className="text-sm font-semibold tabular-nums" style={{ color: scoreColor(pct) }}>{t.score}/10</span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fog">
                              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: scoreColor(pct) }} />
                            </div>
                            {t.comment && <p className="mt-1.5 text-sm leading-relaxed text-slate2">{t.comment}</p>}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <section className="card flex flex-col items-center px-6 py-14 text-center print:hidden">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-tide-light text-tide">
                  {iv.status === "completed" ? <Spinner className="h-6 w-6" /> : <Icon name={iv.status === "live" ? "activity" : "clock"} className="h-6 w-6" />}
                </span>
                <h2 className="mt-4 font-display text-lg font-semibold">
                  {iv.status === "pending" && "Waiting for the candidate"}
                  {iv.status === "live" && "Interview in progress"}
                  {iv.status === "completed" && "Scoring the interview"}
                </h2>
                <p className="mt-1 max-w-sm text-sm text-slate2">
                  {iv.status === "pending" && "The report appears here once the candidate finishes the call."}
                  {iv.status === "live" && "The transcript below updates live. The report is generated when the call ends."}
                  {iv.status === "completed" && "This usually takes a few seconds."}
                </p>
                {hasSpeech && iv.status !== "completed" && (
                  <p className="mt-3 text-sm text-slate2">The call dropped? You can score what was said so far.</p>
                )}
                {hasSpeech && (
                  <button onClick={evaluate} disabled={busy} className="btn-primary mt-5">
                    {busy ? <Spinner /> : <Icon name="refresh" />}
                    {busy ? "Scoring..." : iv.status === "completed" ? "Score again" : "Score now"}
                  </button>
                )}
              </section>
            )}

            {/* ---------- transcript ---------- */}
            <section className="card overflow-hidden">
              <details open={iv.status === "live"} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 sm:px-6">
                  <span className="flex items-center gap-2.5">
                    <Icon name="message" className="h-[18px] w-[18px] text-slate2" />
                    <span className="font-display text-lg font-semibold">Transcript</span>
                    <span className="chip bg-fog text-slate2">{iv.transcript.length} turns</span>
                  </span>
                  <span className="text-sm text-tide group-open:hidden">Show</span>
                  <span className="hidden text-sm text-tide group-open:inline">Hide</span>
                </summary>
                <div className="space-y-4 border-t border-mist bg-fog/40 px-5 py-6 sm:px-6">
                  {iv.transcript.length === 0 && <p className="text-center text-sm text-slate2">Nothing was said yet.</p>}
                  {iv.transcript.map((t, i) => {
                    const ai = t.role === "ai";
                    return (
                      <div key={i} className={`flex gap-3 ${ai ? "" : "flex-row-reverse"}`}>
                        {ai ? (
                          <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ink text-white"><Icon name="sparkle" className="h-3.5 w-3.5" /></span>
                        ) : (
                          <Avatar name={iv.candidate_name} size="h-8 w-8 text-xs" />
                        )}
                        <div className={`max-w-[80%] ${ai ? "" : "text-right"}`}>
                          <div className="text-xs font-medium text-slate2">{ai ? "AI interviewer" : iv.candidate_name}</div>
                          <p className={`mt-1 inline-block rounded-2xl px-4 py-2.5 text-left text-sm leading-relaxed ${
                            ai ? "rounded-tl-sm border border-mist bg-white" : "rounded-tr-sm bg-tide text-white"
                          }`}>{t.text}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </details>
            </section>
          </div>

          {/* ================= sidebar ================= */}
          <aside className="space-y-6">
            {iv.status !== "completed" && (
              <section className="card card-pad print:hidden">
                <h2 className="flex items-center gap-2 font-display text-base font-semibold"><Icon name="link" /> Interview link</h2>
                <p className={`mt-1 text-sm ${iv.is_expired ? "font-medium text-brick" : "text-slate2"}`}>
                  {iv.is_expired ? "Expired" : "Expires"} {fmt(iv.expires_at)}
                </p>
                <button onClick={copyLink} className="btn-secondary mt-4 w-full"><Icon name="copy" /> Copy link</button>

                <div className="mt-5 border-t border-mist pt-5">
                  <label className="label">Extend by
                    <select value={extendHours} onChange={(e) => setExtendHours(e.target.value)} className="input">
                      <option value={24}>1 day</option>
                      <option value={48}>2 days</option>
                      <option value={72}>3 days</option>
                      <option value={168}>1 week</option>
                    </select>
                  </label>
                  {iv.candidate_email && (
                    <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" checked={resend} onChange={(e) => setResend(e.target.checked)} className="h-4 w-4 accent-tide" />
                      Email the link again
                    </label>
                  )}
                  <button onClick={extend} disabled={busy} className="btn-primary mt-4 w-full">
                    {busy ? <Spinner /> : <Icon name="calendar" />}
                    {busy ? "Saving..." : "Extend link"}
                  </button>
                </div>
              </section>
            )}

            {(analysis.matched_skills || analysis.gaps) && (
              <section className="card card-pad">
                <h2 className="font-display text-base font-semibold">CV vs job description</h2>
                {analysis.role_summary && <p className="mt-2 text-sm leading-relaxed text-slate2">{analysis.role_summary}</p>}
                <SkillList title="Matched skills" items={analysis.matched_skills} tone="pine" />
                <SkillList title="Gaps" items={analysis.gaps} tone="brick" />
              </section>
            )}

            {plan.length > 0 && (
              <section className="card card-pad">
                <h2 className="font-display text-base font-semibold">Interview plan</h2>
                <ol className="mt-3 space-y-2.5">
                  {plan.map((topic, i) => (
                    <li key={i} className="flex gap-3 text-sm">
                      <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-fog text-[11px] font-semibold text-slate2">{i + 1}</span>
                      <span>{topic}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </aside>
        </div>

        <p className="mt-10 text-center text-xs text-slate2/70">
          AI-generated decision support. Keep a human in the loop for hiring decisions.
        </p>
      </main>
    </div>
  );
}

function Points({ title, items, tone, icon }) {
  const color = tone === "pine" ? "text-pine bg-[#e9f4ed]" : "text-brick bg-[#fbecea]";
  return (
    <section className="card card-pad">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <ul className="mt-3 space-y-3 text-sm leading-relaxed">
        {items.length === 0 && <li className="text-slate2">None recorded.</li>}
        {items.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full ${color}`}>
              <Icon name={icon} className="h-3 w-3" strokeWidth={2.5} />
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SkillList({ title, items = [], tone }) {
  const chip = tone === "pine" ? "bg-[#e9f4ed] text-pine" : "bg-[#fbecea] text-brick";
  return (
    <div className="mt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate2">{title}</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {items.length === 0 && <span className="text-sm text-slate2">None identified.</span>}
        {items.map((s, i) => <span key={i} className={`chip ${chip}`}>{s}</span>)}
      </div>
    </div>
  );
}

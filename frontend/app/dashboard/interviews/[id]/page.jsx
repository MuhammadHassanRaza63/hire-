"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Nav from "../../../../components/Nav";
import ScoreDial from "../../../../components/ScoreDial";
import StatusBadge from "../../../../components/StatusBadge";
import { api, getToken } from "../../../../lib/api";

const VERDICT = {
  strong_hire: { label: "Strong hire", cls: "bg-pine text-white" },
  hire: { label: "Hire", cls: "bg-pine/15 text-pine" },
  maybe: { label: "Maybe", cls: "bg-signal/25 text-[#8a5a00]" },
  no_hire: { label: "No hire", cls: "bg-brick/15 text-brick" },
};

const fmt = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "-");

export default function ReportPage() {
  const { id } = useParams();
  const router = useRouter();
  const [iv, setIv] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  if (error && !iv) {
    return (
      <div className="min-h-screen"><Nav />
        <p className="mx-auto max-w-3xl px-6 py-10 text-brick">{error}</p>
      </div>
    );
  }
  if (!iv) return <div className="min-h-screen"><Nav /><p className="px-6 py-10 text-slate2">Loading...</p></div>;

  const ev = iv.evaluation;
  const analysis = iv.analysis || {};
  const hasSpeech = (iv.transcript || []).some((t) => t.role === "candidate");

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <Link href="/dashboard" className="text-sm text-slate2 hover:text-ink">Back to interviews</Link>

        <header className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-semibold">{iv.candidate_name}</h1>
            <p className="mt-1 text-slate2">{iv.job_title}{iv.candidate_email ? `, ${iv.candidate_email}` : ""}</p>
          </div>
          <div className="text-right text-sm text-slate2">
            <StatusBadge interview={iv} />
            <div className="mt-2">Started {fmt(iv.started_at)}</div>
            <div>Ended {fmt(iv.ended_at)}</div>
          </div>
        </header>

        {error && <p role="alert" className="mt-4 rounded-md bg-brick/10 px-3 py-2 text-sm text-brick">{error}</p>}

        {/* ---------- evaluation ---------- */}
        {ev ? (
          <section className="mt-8 rounded-md border border-mist bg-white p-6">
            <div className="flex flex-wrap items-center gap-10">
              <ScoreDial value={ev.technical_score} label="Technical" />
              <ScoreDial value={ev.communication_score} label="Communication" />
              <div className="min-w-[240px] flex-1">
                <span className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${VERDICT[ev.recommendation]?.cls}`}>
                  {VERDICT[ev.recommendation]?.label}
                </span>
                <p className="mt-3 max-w-prose leading-relaxed">{ev.summary}</p>
              </div>
            </div>

            <div className="mt-8 grid gap-8 md:grid-cols-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-pine">Strengths</h2>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                  {ev.strengths.length === 0 && <li className="text-slate2">None recorded.</li>}
                  {ev.strengths.map((s, i) => <li key={i} className="border-l-2 border-pine pl-3">{s}</li>)}
                </ul>
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-brick">Weak areas</h2>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                  {ev.weak_areas.length === 0 && <li className="text-slate2">None recorded.</li>}
                  {ev.weak_areas.map((s, i) => <li key={i} className="border-l-2 border-brick pl-3">{s}</li>)}
                </ul>
              </div>
            </div>

            {ev.topic_breakdown.length > 0 && (
              <div className="mt-8">
                <h2 className="font-display text-lg font-semibold">By topic</h2>
                <div className="mt-3 divide-y divide-mist">
                  {ev.topic_breakdown.map((t, i) => (
                    <div key={i} className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 py-3 sm:grid-cols-[220px_90px_1fr]">
                      <div className="font-medium">{t.topic}</div>
                      <div className="tabular-nums text-slate2">{t.score}/10</div>
                      <div className="col-span-2 text-sm text-slate2 sm:col-span-1">{t.comment}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : (
          <section className="mt-8 rounded-md border border-dashed border-mist bg-white p-8 text-center">
            {iv.status === "pending" && <p className="text-slate2">The candidate has not started yet.</p>}
            {iv.status === "live" && <p className="text-slate2">The interview is in progress. This page updates automatically.</p>}
            {iv.status === "completed" && <p className="text-slate2">Scoring the interview. This usually takes a few seconds.</p>}
            {hasSpeech && iv.status !== "completed" && (
              <p className="mt-3 text-sm text-slate2">The call dropped? You can score what was said so far.</p>
            )}
            {hasSpeech && (
              <button onClick={evaluate} disabled={busy}
                className="mt-4 rounded-md bg-tide px-4 py-2 text-sm font-medium text-white hover:bg-tide-dark disabled:opacity-60">
                {busy ? "Scoring..." : iv.status === "completed" ? "Score again" : "Score now"}
              </button>
            )}
          </section>
        )}

        {/* ---------- CV vs JD ---------- */}
        {(analysis.matched_skills || analysis.gaps) && (
          <section className="mt-8">
            <h2 className="font-display text-xl font-semibold">CV against the job description</h2>
            {analysis.role_summary && <p className="mt-2 max-w-prose text-sm text-slate2">{analysis.role_summary}</p>}
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <SkillList title="Matched" items={analysis.matched_skills} tone="pine" />
              <SkillList title="Gaps" items={analysis.gaps} tone="brick" />
            </div>
          </section>
        )}

        {/* ---------- transcript ---------- */}
        <section className="mt-8">
          <details className="rounded-md border border-mist bg-white">
            <summary className="cursor-pointer px-5 py-4 font-display text-xl font-semibold">
              Transcript <span className="text-sm font-normal text-slate2">({iv.transcript.length} turns)</span>
            </summary>
            <div className="space-y-4 border-t border-mist px-5 py-5">
              {iv.transcript.length === 0 && <p className="text-sm text-slate2">Nothing was said yet.</p>}
              {iv.transcript.map((t, i) => (
                <div key={i} className={t.role === "ai" ? "" : "ml-8 border-l-2 border-tide pl-4"}>
                  <div className="text-xs font-medium text-slate2">{t.role === "ai" ? "AI interviewer" : iv.candidate_name}</div>
                  <p className="mt-0.5 leading-relaxed">{t.text}</p>
                </div>
              ))}
            </div>
          </details>
        </section>
      </main>
    </div>
  );
}

function SkillList({ title, items = [], tone }) {
  const chip = tone === "pine" ? "bg-pine/10 text-pine" : "bg-brick/10 text-brick";
  return (
    <div>
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {items.length === 0 && <span className="text-sm text-slate2">None identified.</span>}
        {items.map((s, i) => <span key={i} className={`rounded-full px-2.5 py-1 text-xs ${chip}`}>{s}</span>)}
      </div>
    </div>
  );
}

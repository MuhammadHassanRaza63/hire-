"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Nav from "../../components/Nav";
import StatusBadge from "../../components/StatusBadge";
import { api, getToken } from "../../lib/api";

const field = "w-full rounded-md border border-mist bg-white px-3 py-2 text-sm text-ink outline-none focus:border-tide";

const RECOMMENDATION = {
  strong_hire: ["Strong hire", "text-pine"],
  hire: ["Hire", "text-pine"],
  maybe: ["Maybe", "text-[#8a5a00]"],
  no_hire: ["No hire", "text-brick"],
};

const emptyForm = {
  job_title: "", jd_text: "", candidate_name: "", candidate_email: "",
  max_questions: 6, ttl_hours: 48, send_email: false,
};

export default function Dashboard() {
  const router = useRouter();
  const [interviews, setInterviews] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [cv, setCv] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState("");
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [list, jobList] = await Promise.all([api("/interviews/"), api("/jobs/")]);
      setInterviews(list);
      setJobs(jobList);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (!getToken()) { router.replace("/login"); return; }
    load();
    const t = setInterval(load, 8000); // pick up live / completed changes
    return () => clearInterval(t);
  }, [load, router]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  function applyJob(id) {
    const job = jobs.find((j) => String(j.id) === id);
    if (job) setForm({ ...form, job_title: job.title, jd_text: job.jd_text });
  }

  async function submit(e) {
    e.preventDefault();
    if (!cv) { setError("Attach the candidate's CV as a PDF."); return; }
    setBusy(true);
    setError("");
    setCreated(null);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      fd.append("cv", cv);
      const iv = await api("/interviews/", { method: "POST", form: fd });
      setCreated(iv);
      setForm({ ...emptyForm, job_title: form.job_title, jd_text: form.jd_text }); // keep the job for the next candidate
      setCv(null);
      if (fileRef.current) fileRef.current.value = "";
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy(url) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      window.prompt("Copy this link:", url);
    }
  }

  async function remove(iv) {
    if (!window.confirm(`Delete the interview for ${iv.candidate_name}? This removes the transcript and report.`)) return;
    try {
      await api(`/interviews/${iv.id}/`, { method: "DELETE" });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="min-h-screen">
      <Nav />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[400px_1fr]">
        {/* ---------------- create ---------------- */}
        <section>
          <h1 className="font-display text-2xl font-semibold">Invite a candidate</h1>
          <p className="mt-1 text-sm text-slate2">
            You get a private link. The candidate opens it, talks to the AI, and the report lands here.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-4">
            {jobs.length > 0 && (
              <label className="block text-sm">Reuse a previous job
                <select className={`${field} mt-1`} defaultValue="" onChange={(e) => applyJob(e.target.value)}>
                  <option value="">Start from scratch</option>
                  {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                </select>
              </label>
            )}
            <label className="block text-sm">Job title
              <input className={`${field} mt-1`} value={form.job_title} onChange={set("job_title")} required />
            </label>
            <label className="block text-sm">Job description
              <textarea className={`${field} mt-1 h-40 resize-y`} value={form.jd_text} onChange={set("jd_text")} required minLength={40}
                placeholder="Paste the full job description here." />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">Candidate name
                <input className={`${field} mt-1`} value={form.candidate_name} onChange={set("candidate_name")} required />
              </label>
              <label className="block text-sm">Email <span className="text-slate2">(optional)</span>
                <input type="email" className={`${field} mt-1`} value={form.candidate_email} onChange={set("candidate_email")} />
              </label>
            </div>

            <label className="block text-sm">CV (PDF)
              <input ref={fileRef} type="file" accept="application/pdf" onChange={(e) => setCv(e.target.files[0] || null)}
                className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-tide-light file:px-3 file:py-2 file:text-sm file:font-medium file:text-tide-dark" />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">Questions
                <input type="number" min={3} max={12} className={`${field} mt-1`} value={form.max_questions} onChange={set("max_questions")} />
              </label>
              <label className="block text-sm">Link valid for (hours)
                <input type="number" min={1} max={336} className={`${field} mt-1`} value={form.ttl_hours} onChange={set("ttl_hours")} />
              </label>
            </div>

            <label className={`flex items-start gap-2.5 text-sm ${form.candidate_email ? "" : "opacity-60"}`}>
              <input
                type="checkbox"
                checked={form.send_email}
                disabled={!form.candidate_email}
                onChange={(e) => setForm({ ...form, send_email: e.target.checked })}
                className="mt-0.5 h-4 w-4 flex-none rounded border-mist text-tide focus:ring-tide"
              />
              <span>
                Email the link to the candidate
                <span className="block text-xs text-slate2">
                  {form.candidate_email
                    ? `Sends to ${form.candidate_email}`
                    : "Add the candidate's email above to use this."}
                </span>
              </span>
            </label>

            {error && <p role="alert" className="rounded-md bg-brick/10 px-3 py-2 text-sm text-brick">{error}</p>}

            <button disabled={busy} className="w-full rounded-md bg-tide px-4 py-2.5 font-medium text-white hover:bg-tide-dark disabled:opacity-60">
              {busy ? "Reading the CV and planning questions..." : "Create interview link"}
            </button>
          </form>

          {created && (
            <div className="mt-5 rounded-md border border-tide/30 bg-tide-light p-4">
              <p className="text-sm font-medium text-tide-dark">Link ready for {created.candidate_name}</p>
              <p className="mt-2 break-all rounded bg-white px-2 py-1.5 font-mono text-xs">{created.interview_url}</p>
              <button onClick={() => copy(created.interview_url)} className="mt-3 rounded-md bg-tide px-3 py-1.5 text-sm text-white hover:bg-tide-dark">
                {copied === created.interview_url ? "Copied" : "Copy link"}
              </button>
              {created.emailed && (
                <p className="mt-3 text-xs text-tide-dark">Emailed to {created.candidate_email}.</p>
              )}
              {created.email_error && (
                <p className="mt-3 text-xs text-brick">{created.email_error}</p>
              )}
            </div>
          )}
        </section>

        {/* ---------------- list ---------------- */}
        <section>
          <h2 className="font-display text-2xl font-semibold">Interviews</h2>

          {interviews === null && <p className="mt-6 text-sm text-slate2">Loading...</p>}
          {interviews && interviews.length === 0 && (
            <p className="mt-6 rounded-md border border-dashed border-mist bg-white p-8 text-center text-sm text-slate2">
              No interviews yet. Create your first link on the left and send it to a candidate.
            </p>
          )}

          {interviews && interviews.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-md border border-mist bg-white">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-mist text-slate2">
                  <tr>
                    <th className="px-4 py-3 font-medium">Candidate</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Technical</th>
                    <th className="px-4 py-3 font-medium">Communication</th>
                    <th className="px-4 py-3 font-medium">Verdict</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {interviews.map((iv) => {
                    const rec = RECOMMENDATION[iv.recommendation];
                    const canCopy = iv.status !== "completed" && !iv.is_expired;
                    return (
                      <tr key={iv.id} className="border-b border-mist last:border-0">
                        <td className="px-4 py-3">
                          <Link href={`/dashboard/interviews/${iv.id}`} className="font-medium hover:text-tide">{iv.candidate_name}</Link>
                          <div className="text-xs text-slate2">{iv.job_title}</div>
                        </td>
                        <td className="px-4 py-3"><StatusBadge interview={iv} /></td>
                        <td className="px-4 py-3 tabular-nums">{iv.technical_score ?? "-"}</td>
                        <td className="px-4 py-3 tabular-nums">{iv.communication_score ?? "-"}</td>
                        <td className={`px-4 py-3 font-medium ${rec ? rec[1] : "text-slate2"}`}>{rec ? rec[0] : iv.status === "completed" ? "Scoring..." : "-"}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canCopy && (
                            <button onClick={() => copy(iv.interview_url)} className="mr-3 text-tide hover:underline">
                              {copied === iv.interview_url ? "Copied" : "Copy link"}
                            </button>
                          )}
                          <Link href={`/dashboard/interviews/${iv.id}`} className="mr-3 text-tide hover:underline">Open</Link>
                          <button onClick={() => remove(iv)} className="text-slate2 hover:text-brick">Delete</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

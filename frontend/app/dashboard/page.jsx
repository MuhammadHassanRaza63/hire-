"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Nav from "../../components/Nav";
import PageHero from "../../components/PageHero";
import StatusBadge, { statusKey } from "../../components/StatusBadge";
import { ScoreBar } from "../../components/ScoreDial";
import { Avatar } from "../../components/Brand";
import Icon from "../../components/Icon";
import Spinner from "../../components/Spinner";
import { api, getCompany, getToken } from "../../lib/api";

const RECOMMENDATION = {
  strong_hire: ["Strong hire", "bg-pine text-white"],
  hire: ["Hire", "bg-[#e9f4ed] text-pine"],
  maybe: ["Maybe", "bg-[#fdf3e1] text-[#8a5a00]"],
  no_hire: ["No hire", "bg-[#fbecea] text-brick"],
};

const FILTERS = [
  ["all", "All"],
  ["pending", "Not started"],
  ["live", "In progress"],
  ["completed", "Completed"],
  ["expired", "Expired"],
];

const emptyForm = {
  job_title: "", jd_text: "", candidate_name: "", candidate_email: "",
  max_questions: 6, ttl_hours: 48, send_email: false,
};

const relTime = (d) => {
  if (!d) return "";
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(d).toLocaleDateString([], { day: "numeric", month: "short" });
};

export default function Dashboard() {
  const router = useRouter();
  const [interviews, setInterviews] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [cv, setCv] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [company, setCompany] = useState("");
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
    setCompany(getCompany());
    load();
    const t = setInterval(load, 8000); // pick up live / completed changes
    return () => clearInterval(t);
  }, [load, router]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  function applyJob(id) {
    const job = jobs.find((j) => String(j.id) === id);
    if (job) setForm({ ...form, job_title: job.title, jd_text: job.jd_text });
  }

  function pickFile(file) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("The CV must be a PDF file.");
      return;
    }
    setError("");
    setCv(file);
  }

  function clearFile() {
    setCv(null);
    if (fileRef.current) fileRef.current.value = "";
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
      clearFile();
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

  const stats = useMemo(() => {
    const list = interviews || [];
    const scored = list.filter((i) => i.technical_score != null);
    const avg = scored.length ? Math.round(scored.reduce((s, i) => s + i.technical_score, 0) / scored.length) : null;
    return {
      total: list.length,
      waiting: list.filter((i) => statusKey(i) === "pending").length,
      live: list.filter((i) => statusKey(i) === "live").length,
      completed: list.filter((i) => i.status === "completed").length,
      avg,
    };
  }, [interviews]);

  const counts = useMemo(() => {
    const c = { all: 0, pending: 0, live: 0, completed: 0, expired: 0 };
    (interviews || []).forEach((i) => { c.all += 1; c[statusKey(i)] += 1; });
    return c;
  }, [interviews]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (interviews || []).filter((i) =>
      (filter === "all" || statusKey(i) === filter) &&
      (!q || i.candidate_name.toLowerCase().includes(q) || i.job_title.toLowerCase().includes(q) ||
        (i.candidate_email || "").toLowerCase().includes(q))
    );
  }, [interviews, filter, query]);

  return (
    <div className="min-h-screen">
      <Nav />

      {/* ---------------- header ---------------- */}
      <PageHero>
        <p className="eyebrow text-mint-bright">{company || "Dashboard"}</p>
        <h1 className="mt-1.5 font-display text-4xl font-bold tracking-tight sm:text-5xl">
          Your <span className="bg-gradient-to-r from-mint-bright to-[#7ef0c4] bg-clip-text text-transparent">interviews</span>
        </h1>
        <p className="mt-2 max-w-xl text-white/70">Invite candidates, follow their calls live and review scored reports.</p>
      </PageHero>

      <main className="relative mx-auto -mt-14 max-w-7xl px-4 pb-10 sm:-mt-16 sm:px-6">
        {/* ---------------- stats ---------------- */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat icon="users" label="Total candidates" value={stats.total} />
          <Stat icon="clock" label="Awaiting candidate" value={stats.waiting} />
          <Stat icon="activity" label="Completed" value={stats.completed} sub={stats.live ? `${stats.live} live now` : null} live={stats.live > 0} />
          <Stat icon="chart" label="Avg. technical score" value={stats.avg ?? "-"} />
        </div>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[400px_1fr]">
          {/* ---------------- create ---------------- */}
          <section className="card min-w-0 lg:sticky lg:top-24">
            <div className="flex items-center gap-3 border-b border-mist px-5 py-4 sm:px-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mint text-navy-deep shadow-mint">
                <Icon name="sparkle" className="h-[18px] w-[18px]" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold leading-tight">Invite a candidate</h2>
                <p className="text-xs text-slate2">The AI reads the CV and plans questions for this role.</p>
              </div>
            </div>

            <form onSubmit={submit} className="space-y-5 px-5 py-5 sm:px-6">
              <FormStep n={1} title="The role">
                {jobs.length > 0 && (
                  <label className="label">Reuse a previous job
                    <select className="input" defaultValue="" onChange={(e) => applyJob(e.target.value)}>
                      <option value="">Start from scratch</option>
                      {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                    </select>
                  </label>
                )}
                <label className="label">Job title
                  <input className="input" value={form.job_title} onChange={set("job_title")} required placeholder="e.g. Senior Backend Engineer" />
                </label>
                <label className="label">Job description
                  <textarea className="input h-36 resize-y leading-relaxed" value={form.jd_text} onChange={set("jd_text")} required minLength={40}
                    placeholder="Paste the full job description: responsibilities, must-have skills, nice-to-haves." />
                  <span className="hint block text-right tabular-nums">{form.jd_text.length} characters</span>
                </label>
              </FormStep>

              <FormStep n={2} title="The candidate">
                {/* details on the left, CV on the right */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-3">
                    <label className="label">Full name
                      <input className="input" value={form.candidate_name} onChange={set("candidate_name")} required />
                    </label>
                    <label className="label">Email <span className="font-normal text-slate2">(optional)</span>
                      <input type="email" className="input" value={form.candidate_email} onChange={set("candidate_email")} />
                    </label>
                  </div>

                  <div className="flex flex-col">
                    <span className="label">CV</span>
                    {cv ? (
                      <div className="mt-1.5 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-mint/40 bg-mint-light/60 px-3 py-3 text-center">
                        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white text-mint-dark shadow-card">
                          <Icon name="file" />
                        </span>
                        <p className="w-full truncate text-sm font-medium" title={cv.name}>{cv.name}</p>
                        <p className="text-xs text-slate2">{(cv.size / 1024).toFixed(0)} KB, PDF</p>
                        <button type="button" onClick={clearFile} className="btn-ghost btn-sm -mb-1 hover:text-brick" aria-label="Remove CV">
                          <Icon name="x" className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    ) : (
                      <label
                        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files[0]); }}
                        className={`mt-1.5 flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-3 py-4 text-center transition ${
                          dragging ? "border-mint bg-mint-light/60" : "border-mist bg-fog/50 hover:border-mint/60 hover:bg-mint-light/30"
                        }`}
                      >
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-mint-dark shadow-card">
                          <Icon name="upload" />
                        </span>
                        <span className="mt-2 text-sm font-medium">Drop CV or <span className="text-mint-dark">browse</span></span>
                        <span className="mt-0.5 text-xs text-slate2">PDF, up to 8 MB</span>
                        <input ref={fileRef} type="file" accept="application/pdf" className="sr-only"
                          onChange={(e) => pickFile(e.target.files[0] || null)} />
                      </label>
                    )}
                  </div>
                </div>
              </FormStep>

              <FormStep n={3} title="Interview settings">
                <div className="grid grid-cols-2 gap-3">
                  <label className="label">Questions
                    <input type="number" min={3} max={12} className="input" value={form.max_questions} onChange={set("max_questions")} />
                  </label>
                  <label className="label">Link valid for
                    <select className="input" value={form.ttl_hours} onChange={set("ttl_hours")}>
                      <option value={24}>1 day</option>
                      <option value={48}>2 days</option>
                      <option value={72}>3 days</option>
                      <option value={168}>1 week</option>
                      <option value={336}>2 weeks</option>
                    </select>
                  </label>
                </div>

                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border border-mist p-3 transition hover:border-tide/40 ${form.candidate_email ? "" : "cursor-not-allowed opacity-60"}`}>
                  <input
                    type="checkbox"
                    checked={form.send_email}
                    disabled={!form.candidate_email}
                    onChange={(e) => setForm({ ...form, send_email: e.target.checked })}
                    className="mt-0.5 h-4 w-4 flex-none rounded border-mist accent-tide"
                  />
                  <span className="text-sm">
                    <span className="flex items-center gap-1.5 font-medium"><Icon name="mail" className="h-3.5 w-3.5" /> Email the link to the candidate</span>
                    <span className="mt-0.5 block text-xs text-slate2">
                      {form.candidate_email ? `Sends to ${form.candidate_email}` : "Add the candidate's email above to use this."}
                    </span>
                  </span>
                </label>
              </FormStep>

              {error && <p role="alert" className="alert-error">{error}</p>}

              <button disabled={busy} className="btn-primary w-full py-3">
                {busy ? <Spinner /> : <Icon name="link" />}
                {busy ? "Reading the CV and planning questions..." : "Create interview link"}
              </button>
            </form>

            {created && (
              <div className="mx-5 mb-5 animate-fade-up rounded-xl border border-pine/25 bg-[#f1f8f3] p-4 sm:mx-6">
                <p className="flex items-center gap-2 text-sm font-semibold text-pine">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-pine text-white"><Icon name="check" className="h-3 w-3" strokeWidth={3} /></span>
                  Link ready for {created.candidate_name}
                </p>
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-mist bg-white p-1.5 pl-3">
                  <p className="min-w-0 flex-1 truncate font-mono text-xs text-slate2">{created.interview_url}</p>
                  <button onClick={() => copy(created.interview_url)} className="btn-dark btn-sm">
                    <Icon name={copied === created.interview_url ? "check" : "copy"} className="h-3.5 w-3.5" />
                    {copied === created.interview_url ? "Copied" : "Copy"}
                  </button>
                </div>
                {created.emailed && <p className="mt-2.5 text-xs text-pine">Emailed to {created.candidate_email}.</p>}
                {created.email_error && <p className="mt-2.5 text-xs text-brick">{created.email_error}</p>}
              </div>
            )}
          </section>

          {/* ---------------- list ---------------- */}
          <section className="card min-w-0 overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-mist px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1" role="tablist" aria-label="Filter interviews">
                {FILTERS.map(([key, label]) => (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={filter === key}
                    onClick={() => setFilter(key)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      filter === key ? "bg-ink text-white" : "text-slate2 hover:bg-fog hover:text-ink"
                    }`}
                  >
                    {label}
                    <span className={`ml-1.5 tabular-nums ${filter === key ? "text-white/60" : "text-slate2/60"}`}>{counts[key]}</span>
                  </button>
                ))}
              </div>
              <label className="relative block flex-none sm:w-56">
                <span className="sr-only">Search interviews</span>
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate2"><Icon name="search" /></span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or role"
                  className="input mt-0 py-2 pl-9" />
              </label>
            </div>

            {interviews === null && <ListSkeleton />}

            {interviews && interviews.length === 0 && (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-tide-light text-tide">
                  <Icon name="mic" className="h-6 w-6" />
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold">No interviews yet</h3>
                <p className="mt-1 max-w-sm text-sm text-slate2">
                  Create your first link with the form, send it to a candidate, and the report will appear here.
                </p>
              </div>
            )}

            {interviews && interviews.length > 0 && visible.length === 0 && (
              <p className="px-6 py-14 text-center text-sm text-slate2">No interviews match this filter.</p>
            )}

            {visible.length > 0 && (
              <>
                {/* desktop: table */}
                <table className="hidden w-full text-left text-sm md:table">
                  <thead className="bg-fog/60 text-xs uppercase tracking-wider text-slate2">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Candidate</th>
                      <th className="w-px whitespace-nowrap px-3 py-3 font-semibold">Status</th>
                      <th className="w-px whitespace-nowrap px-3 py-3 font-semibold">Scores</th>
                      <th className="w-px whitespace-nowrap px-3 py-3 font-semibold">Verdict</th>
                      <th className="w-px px-4 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mist">
                    {visible.map((iv) => (
                      <tr key={iv.id} className="group transition hover:bg-fog/50">
                        <td className="max-w-0 px-5 py-3.5">
                          <CandidateCell iv={iv} />
                        </td>
                        <td className="px-3 py-3.5"><StatusBadge interview={iv} /></td>
                        <td className="px-3 py-3.5"><Scores iv={iv} /></td>
                        <td className="px-3 py-3.5"><Verdict iv={iv} /></td>
                        <td className="whitespace-nowrap py-3.5 pl-1 pr-4 text-right">
                          <RowActions iv={iv} copied={copied} onCopy={copy} onDelete={remove} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* mobile: stacked cards */}
                <ul className="divide-y divide-mist md:hidden">
                  {visible.map((iv) => (
                    <li key={iv.id} className="px-4 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1"><CandidateCell iv={iv} /></div>
                        <RowActions iv={iv} copied={copied} onCopy={copy} onDelete={remove} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2.5 pl-12">
                        <StatusBadge interview={iv} />
                        <Verdict iv={iv} />
                        {iv.technical_score != null && <div className="basis-full"><Scores iv={iv} inline /></div>}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function CandidateCell({ iv }) {
  return (
    <Link href={`/dashboard/interviews/${iv.id}`} className="group flex min-w-0 items-center gap-3">
      <Avatar name={iv.candidate_name} />
      <span className="min-w-0">
        <span className="block truncate font-medium group-hover:text-tide">{iv.candidate_name}</span>
        <span className="block truncate text-xs text-slate2">{iv.job_title} · {relTime(iv.created_at)}</span>
      </span>
    </Link>
  );
}

function Scores({ iv, inline = false }) {
  if (iv.technical_score == null && iv.communication_score == null) return <span className="text-slate2/60">-</span>;
  return (
    <div className={inline ? "flex flex-wrap gap-x-5 gap-y-1" : "space-y-1"}>
      {[["Tech", iv.technical_score], ["Comm", iv.communication_score]].map(([label, v]) => (
        <div key={label} className="flex items-center gap-2">
          <span className="w-9 text-[11px] font-medium uppercase tracking-wide text-slate2">{label}</span>
          <ScoreBar value={v} />
        </div>
      ))}
    </div>
  );
}

function Verdict({ iv }) {
  const rec = RECOMMENDATION[iv.recommendation];
  if (rec) return <span className={`chip whitespace-nowrap ${rec[1]}`}>{rec[0]}</span>;
  if (iv.status === "completed") {
    return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate2"><Spinner className="h-3 w-3" /> Scoring</span>;
  }
  return <span className="text-slate2/60">-</span>;
}

function RowActions({ iv, copied, onCopy, onDelete }) {
  const canCopy = iv.status !== "completed" && !iv.is_expired;
  const isCopied = copied === iv.interview_url;
  return (
    <div className="inline-flex flex-none items-center gap-0.5">
      {canCopy && (
        <button onClick={() => onCopy(iv.interview_url)} className="btn-ghost btn-sm px-2"
          title="Copy interview link" aria-label={`Copy interview link for ${iv.candidate_name}`}>
          <Icon name={isCopied ? "check" : "copy"} className={`h-3.5 w-3.5 ${isCopied ? "text-pine" : ""}`} />
        </button>
      )}
      <Link href={`/dashboard/interviews/${iv.id}`} className="btn-ghost btn-sm px-2 text-tide hover:text-tide-dark"
        title="Open report" aria-label={`Open report for ${iv.candidate_name}`}>
        <Icon name="arrowRight" className="h-4 w-4" />
      </Link>
      <button onClick={() => onDelete(iv)} className="btn-ghost btn-sm px-2 hover:text-brick"
        title="Delete" aria-label={`Delete ${iv.candidate_name}`}>
        <Icon name="trash" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function Stat({ icon, label, value, sub, live }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate2 sm:text-sm">{label}</span>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mint-light text-mint-dark">
          <Icon name={icon} className="h-5 w-5" strokeWidth={2} />
        </span>
      </div>
      <p className="mt-2 font-display text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
      {sub && (
        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#8a5a00]">
          {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal" />}
          {sub}
        </p>
      )}
    </div>
  );
}

function FormStep({ n, title, children }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-mint text-[10px] font-bold text-navy-deep">{n}</span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function ListSkeleton() {
  return (
    <div className="divide-y divide-mist" aria-label="Loading interviews">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-4">
          <span className="h-9 w-9 animate-pulse rounded-full bg-fog" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-40 animate-pulse rounded bg-fog" />
            <span className="block h-2.5 w-24 animate-pulse rounded bg-fog" />
          </span>
          <span className="h-5 w-20 animate-pulse rounded-full bg-fog" />
        </div>
      ))}
    </div>
  );
}

import Image from "next/image";
import Link from "next/link";
import { Wordmark } from "../components/Brand";
import Icon from "../components/Icon";
import AuthButton from "../components/landing/AuthButton";
import Wave from "../components/Wave";
import Faq from "../components/landing/Faq";
import TypedWordmark from "../components/landing/TypedWordmark";

const NAV = [
  ["Home", "#top"],
  ["Features", "#features"],
  ["How It Works", "#how-it-works"],
  ["FAQ", "#faq"],
];

const FEATURES = [
  ["mic", "Natural Spoken Interviews", "Candidates talk to an AI that has read their CV and the job description.", "bg-mint-light text-mint-dark"],
  ["target", "Questions that Probe the CV", "Every claim and skill gap gets a follow-up, not a generic script.", "bg-[#e6effb] text-[#2f6fd6]"],
  ["chart", "A Scored Report in Minutes", "Technical and communication scores, strengths, gaps and the full transcript.", "bg-[#efe9fb] text-[#6b46c1]"],
  ["bolt", "Save Time & Hire Better", "Automate the first screen and spend your time on the best candidates.", "bg-mint-light text-mint-dark"],
];

const STEPS = [
  ["file", "Add Job Details", "Paste the job description and upload the candidate's CV."],
  ["link", "Share a Link", "Send the private, time-limited interview link to your candidate."],
  ["chart", "Get Results", "Receive a detailed, scored report as soon as the call ends."],
];

const TRUST = [
  ["shieldCheck", "Built for Hiring Teams", "Screen every applicant, not just the first few you have time for."],
  ["lock", "Private by Design", "CVs are stored privately and every link expires."],
  ["globe", "No Installation", "Candidates join from their browser."],
  ["shield", "Privacy First", "Old candidate data is deleted automatically."],
];

const FAQ = [
  ["What does the candidate need?", "A computer with a microphone and an up-to-date Chrome browser. They open the link, allow the microphone and start talking. No account or download is needed."],
  ["How does the AI know what to ask?", "When you create the link, HirePlus compares the CV with the job description and plans the topics to cover. During the call it follows up on vague answers and moves on when a topic is covered."],
  ["What is in the report?", "Technical and communication scores, an overall recommendation, strengths, gaps and the full transcript, so you can check every score against what was actually said."],
  ["How long do links and interviews last?", "Links expire after 48 hours by default and can be extended from the dashboard. An interview is capped at about 20 minutes."],
  ["What happens to candidate data?", "CVs must be real PDFs and are stored under random names. Candidates, CVs, transcripts and reports are deleted automatically after the retention period you set."],
];

function ReportPreview() {
  const score = 92;
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative w-full max-w-sm rotate-[-3deg] rounded-2xl bg-white p-5 text-ink shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]">
      <span className="absolute -right-3 -top-3 rounded-lg bg-mint px-2.5 py-1 text-xs font-bold text-navy-deep shadow-mint">PDF</span>
      <p className="font-display text-lg font-semibold">Interview Report</p>
      <div className="mt-3 flex items-center gap-5">
        <div className="relative h-24 w-24 flex-none">
          <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="40" cy="40" r={r} fill="none" stroke="#e3f8ef" strokeWidth="7" />
            <circle cx="40" cy="40" r={r} fill="none" stroke="#22c98b" strokeWidth="7" strokeLinecap="round"
              strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] font-medium text-slate2">Score</span>
            <span className="font-display text-2xl font-bold text-mint-dark">{score}%</span>
          </div>
        </div>
        <ul className="space-y-1.5 text-sm">
          {["Communication", "Technical Knowledge", "Problem Solving", "Overall Performance"].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-mint text-white">
                <Icon name="check" className="h-3 w-3" strokeWidth={3} />
              </span>
              {t}
            </li>
          ))}
        </ul>
      </div>
      <svg viewBox="0 0 300 50" className="mt-4 h-12 w-full" aria-hidden="true">
        <polyline fill="none" stroke="#22c98b" strokeWidth="2.5" strokeLinejoin="round"
          points="0,38 30,30 60,34 90,22 120,28 150,18 180,26 210,20 240,24 270,12 300,8" />
        {[[0, 38], [60, 34], [120, 28], [180, 26], [240, 24], [300, 8]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="3.5" fill="#fff" stroke="#22c98b" strokeWidth="2" />
        ))}
      </svg>
      <p className="mt-1 text-[11px] text-slate2/70">Sample report</p>
    </div>
  );
}

export default function Landing() {
  return (
    <div id="top" className="bg-white text-ink">
      {/* ---------- hero ---------- */}
      <header className="relative isolate overflow-hidden bg-navy-deep text-white">
        <Image src="/landing/hero.webp" alt="" fill priority sizes="100vw"
          className="-z-20 object-cover object-[72%_center] opacity-60 sm:opacity-80 lg:opacity-100" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-deep via-navy-deep/85 to-navy-deep/10" />

        <nav className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-5 sm:px-8">
          <Link href="/" aria-label="HirePlus home"><Wordmark mint size="text-2xl" /></Link>
          <ul className="hidden items-center gap-9 text-[15px] text-white/80 md:flex">
            {NAV.map(([label, href], i) => (
              <li key={href}>
                <a href={href} className={`transition hover:text-white ${i === 0 ? "border-b-2 border-mint pb-1 text-mint-bright" : ""}`}>{label}</a>
              </li>
            ))}
          </ul>
          <AuthButton />
        </nav>

        <div className="mx-auto max-w-7xl px-5 pb-32 pt-10 sm:px-8 sm:pb-40 lg:pt-16">
          <div className="max-w-[62rem] animate-fade-up">
            <h1 className="font-display text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              The first interview happens{" "}
              <span className="bg-gradient-to-r from-mint-bright to-[#7ef0c4] bg-clip-text text-transparent lg:block">while you sleep.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/75 sm:text-xl">
              Paste the job description, upload a CV and send one link. Wake up to a scored, evidence-backed report.
            </p>
            <div className="mt-9 flex flex-wrap gap-4">
              <Link href="/login?mode=register"
                className="inline-flex items-center gap-2 rounded-full bg-mint px-7 py-3.5 text-base font-bold text-navy-deep shadow-mint transition hover:bg-mint-bright">
                Get Started Free <Icon name="arrowRight" className="h-5 w-5" strokeWidth={2.25} />
              </Link>
              <a href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3.5 text-base font-semibold text-white transition hover:border-white hover:bg-white/10">
                <Icon name="play" className="h-5 w-5" /> See How It Works
              </a>
            </div>
          </div>
        </div>

        <p className="pointer-events-none absolute bottom-24 right-8 hidden rotate-[-6deg] text-right text-3xl leading-snug text-white/95 lg:block"
          style={{ fontFamily: '"Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive' }}>
          Smarter Hiring.<br />Faster Decisions.
        </p>
        <Wave fill="#ffffff" />
      </header>

      {/* ---------- features ---------- */}
      <section id="features" className="relative scroll-mt-6 px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl text-center">
          <span className="inline-block rounded-full bg-mint-light px-4 py-1 text-sm font-semibold text-mint-dark">Powerful Features</span>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">Everything you need for smarter hiring</h2>
        </div>
        <div className="mx-auto mt-10 grid max-w-7xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(([icon, title, body, tone]) => (
            <div key={title} className="flex gap-4 rounded-2xl border border-mist bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
              <span className={`flex h-14 w-14 flex-none items-center justify-center rounded-full ${tone}`}>
                <Icon name={icon} className="h-7 w-7" strokeWidth={2} />
              </span>
              <div>
                <h3 className="font-semibold leading-snug">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate2">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- how it works ---------- */}
      <section id="how-it-works" className="relative scroll-mt-6 overflow-hidden bg-gradient-to-br from-navy-deep via-navy to-[#0a3b3f] px-5 py-16 text-white sm:px-8">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.6fr_1fr]">
          <div>
            <p className="font-semibold text-mint-bright">How It Works</p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">Just 3 Simple Steps</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-4">
              {STEPS.map(([icon, title, body], i) => (
                <li key={title} className="relative flex items-start gap-3">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-mint font-bold text-navy-deep">{i + 1}</span>
                  <span className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-white/[0.08] text-mint-bright ring-1 ring-white/10">
                    <Icon name={icon} className="h-7 w-7" strokeWidth={2} />
                  </span>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-white/65">{body}</p>
                  </div>
                  {i < STEPS.length - 1 && (
                    <Icon name="arrowRight" className="absolute -right-3 top-3 hidden h-5 w-5 text-white/40 md:block" />
                  )}
                </li>
              ))}
            </ol>
          </div>
          <div className="flex justify-center lg:justify-end"><ReportPreview /></div>
        </div>
      </section>

      {/* ---------- trust strip ---------- */}
      <section className="border-b border-mist px-5 py-10 sm:px-8">
        <ul className="mx-auto grid max-w-7xl gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-mist">
          {TRUST.map(([icon, title, body]) => (
            <li key={title} className="flex items-start gap-3 lg:px-6 lg:first:pl-0">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-mint text-white">
                <Icon name={icon} className="h-5 w-5" strokeWidth={2} />
              </span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-0.5 text-sm text-slate2">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="scroll-mt-6 px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <span className="block h-1 w-10 rounded-full bg-mint" />
            <p className="mt-3 font-semibold text-mint-dark">Questions</p>
            <h2 className="mt-1 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Everything you need<br />to know.
            </h2>
            <p className="mt-3 text-slate2">How HirePlus runs the first round, and what happens to your data.</p>
          </div>
          <Faq items={FAQ} />
        </div>
      </section>

      {/* ---------- call to action ---------- */}
      <section className="px-3 pb-10 sm:px-4 sm:pb-14">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-r from-navy-deep via-navy to-[#0a3b3f] px-6 py-10 text-white sm:px-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-mint/20 blur-3xl" />
          <div className="relative mx-auto flex max-w-7xl flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-5">
              <Icon name="rocket" className="hidden h-14 w-14 flex-none text-mint-bright sm:block" strokeWidth={1.5} />
              <div>
                <h2 className="font-display text-2xl font-bold sm:text-3xl">Ready to transform your hiring process?</h2>
                <p className="mt-1 text-white/70">Create an account and send your first AI interview in minutes.</p>
              </div>
            </div>
            <Link href="/login?mode=register"
              className="inline-flex flex-none items-center gap-2 rounded-full bg-mint px-7 py-3.5 font-bold text-navy-deep shadow-mint transition hover:bg-mint-bright">
              Get Started Free <Icon name="arrowRight" className="h-5 w-5" strokeWidth={2.25} />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- footer + giant wordmark ---------- */}
      <footer className="relative overflow-hidden bg-navy-deep text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_75%_0%,rgba(34,201,139,0.16),transparent_60%),radial-gradient(40rem_24rem_at_10%_100%,rgba(70,60,160,0.18),transparent_60%)]" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 pt-10 text-sm text-white/60 sm:flex-row sm:px-8">
          <span>© {new Date().getFullYear()} HirePlus. AI screening interviews for hiring teams.</span>
          <div className="flex gap-6">
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#how-it-works" className="hover:text-white">How It Works</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
            <Link href="/login" className="hover:text-white">Sign In</Link>
          </div>
        </div>
        <div className="relative mx-auto mt-6 max-w-[100rem] px-3 sm:px-6">
          <TypedWordmark />
        </div>
      </footer>
    </div>
  );
}

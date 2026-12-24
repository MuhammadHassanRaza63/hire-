"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import MicWave from "../../../components/MicWave";
import { Wordmark } from "../../../components/Brand";
import Wave from "../../../components/Wave";
import Icon from "../../../components/Icon";
import Spinner from "../../../components/Spinner";
import { api } from "../../../lib/api";
import { useVoiceInterview } from "../../../lib/useVoiceInterview";

const STATUS = {
  connecting: { text: "Connecting...", tone: "bg-fog text-slate2", dot: "bg-slate2/50" },
  thinking: { text: "Interviewer is thinking", tone: "bg-fog text-slate2", dot: "bg-slate2 animate-pulse" },
  speaking: { text: "Interviewer is speaking", tone: "bg-navy text-white", dot: "bg-mint-bright animate-pulse" },
  listening: { text: "Your turn. Speak when you're ready.", tone: "bg-mint-light text-mint-dark ring-1 ring-mint/40", dot: "bg-mint animate-pulse" },
};

const TIPS = [
  ["volume", "Find a quiet spot", "Background noise makes it harder to hear you."],
  ["headphones", "Use headphones", "They stop the interviewer's voice echoing into your mic."],
  ["mic", "Speak naturally", "Pause when you're done. The interviewer will reply."],
];

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function CandidateInterview() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [consent, setConsent] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  const { status, caption, level, error, start, end } = useVoiceInterview(token);

  useEffect(() => {
    api(`/public/interview/${token}/`, { auth: false })
      .then(setInfo)
      .catch(() => setLoadError("This interview link is not valid. Check the link you were sent."));
  }, [token]);

  // Local call timer, for the candidate's reference only.
  const inCall = ["thinking", "speaking", "listening"].includes(status);
  useEffect(() => {
    if (!inCall) return;
    if (!startedAt.current) startedAt.current = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [inCall]);

  if (loadError) return <Screen icon="x" tone="brick" title="Link not valid" body={loadError} />;
  if (!info) return <Screen loading />;
  if (info.state === "completed") return <Screen icon="check" tone="pine" title="Interview completed" body="You've already finished this interview. Thank you for your time." />;
  if (info.state === "expired") return <Screen icon="clock" tone="brick" title="This link has expired" body="Ask the hiring team to send you a new interview link." />;

  const firstName = (info.candidate_name || "").split(" ")[0];

  if (status === "ended") {
    return (
      <Screen icon="check" tone="pine" title={`Thank you, ${firstName}`}
        body={`That's everything. The hiring team at ${info.company_name} will review your interview and get back to you. You can close this tab.`} />
    );
  }

  /* ---------------- pre-call ---------------- */
  if (status === "idle" || (status === "error" && !caption)) {
    return (
      <Shell company={info.company_name}>
        <div className="w-full max-w-xl animate-fade-up">
          <div className="card overflow-hidden">
            <div className="backdrop-ink relative px-6 py-8 text-white sm:px-8">
              <div className="grid-lines pointer-events-none absolute inset-0" />
              <div className="relative">
                <p className="eyebrow text-mint-bright">{info.company_name}</p>
                <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Hi {firstName}, <span className="text-mint-bright">welcome.</span></h1>
                <p className="mt-3 leading-relaxed text-white/70">
                  This is a short spoken interview for the <span className="font-medium text-white">{info.job_title}</span> role,
                  led by an AI interviewer that has read your CV.
                </p>
                <div className="mt-5 flex flex-wrap gap-2 text-xs">
                  <span className="chip gap-1.5 bg-white/10 text-white/85"><Icon name="clock" className="h-3.5 w-3.5" /> About {info.max_minutes} minutes</span>
                  <span className="chip gap-1.5 bg-white/10 text-white/85"><Icon name="mic" className="h-3.5 w-3.5" /> Voice only, no video</span>
                </div>
              </div>
            </div>

            <div className="px-6 py-6 sm:px-8">
              <ul className="grid gap-3 sm:grid-cols-3">
                {TIPS.map(([icon, title, body]) => (
                  <li key={title} className="flex gap-3 rounded-xl border border-mist bg-fog/50 p-3.5 sm:block">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-mint-light text-mint-dark"><Icon name={icon} strokeWidth={2} /></span>
                    <div>
                      <p className="text-sm font-medium sm:mt-2.5">{title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate2">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>

              {error && <p role="alert" className="alert-error mt-5">{error}</p>}

              <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-mist p-4 text-sm text-slate2 transition hover:border-mint/60">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 flex-none accent-mint"
                />
                <span>
                  I understand this is an AI-led interview: my voice is transcribed, and the transcript and an
                  automated evaluation are shared with {info.company_name}.
                </span>
              </label>

              <button onClick={start} disabled={!consent} className="btn-primary mt-5 w-full py-3.5 text-base">
                <Icon name="mic" className="h-5 w-5" />
                Allow microphone and begin
              </button>
              <p className="mt-3 text-center text-xs text-slate2">Works best in Chrome on a laptop or desktop.</p>
            </div>
          </div>
        </div>
      </Shell>
    );
  }

  /* ---------------- in call ---------------- */
  const s = STATUS[status];
  return (
    <Shell
      company={info.company_name}
      right={inCall && (
        <span className="chip gap-1.5 bg-white/10 font-mono tabular-nums text-white ring-1 ring-white/15">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brick" /> {clock(elapsed)}
        </span>
      )}
    >
      <div className="flex w-full max-w-2xl flex-col items-center">
        <p className="text-sm font-medium text-slate2">{info.job_title} interview</p>
        <MicWave status={status} level={level} />

        {s && status !== "error" && (
          <span className={`chip gap-2 px-3.5 py-1.5 text-sm ${s.tone}`} aria-live="polite">
            <span className={`h-2 w-2 rounded-full ${s.dot}`} /> {s.text}
          </span>
        )}
        {error && <p role="alert" className="alert-error mt-4 max-w-md text-center">{error}</p>}

        <div className="mt-8 min-h-[96px] w-full">
          {caption && (
            <div className="card mx-auto max-w-xl px-6 py-5 text-center animate-fade-up" key={caption}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate2">Interviewer</p>
              <p className="mt-2 text-lg leading-relaxed text-ink/85">{caption}</p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-10">
        <button
          onClick={() => {
            if (window.confirm("End the interview now? You won't be able to continue it later.")) end();
          }}
          disabled={status === "error" || status === "connecting"}
          className="btn-secondary rounded-full px-5 text-slate2 hover:border-brick/40 hover:bg-[#fbecea] hover:text-brick"
        >
          <Icon name="phoneOff" /> End interview
        </button>
      </div>
    </Shell>
  );
}

function Shell({ company, right, children }) {
  return (
    <div className="backdrop-brand flex min-h-screen flex-col">
      <header className="backdrop-ink relative overflow-hidden pb-10 text-white">
        <div className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
          <Wordmark mint />
          <div className="flex items-center gap-3">
            {right}
            {company && !right && <span className="text-sm text-white/70">Interview for {company}</span>}
          </div>
        </div>
        <Wave className="h-10" />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-5 pb-10">{children}</main>
      <footer className="pb-6 text-center text-xs text-slate2/70">
        <span className="inline-flex items-center gap-1.5"><Icon name="shield" className="h-3.5 w-3.5" /> Powered by HirePlus. Your interview is private to the hiring team.</span>
      </footer>
    </div>
  );
}

function Screen({ icon, tone, title, body, loading }) {
  const toneCls = tone === "pine" ? "bg-mint text-navy-deep shadow-mint" : tone === "brick" ? "bg-[#fbecea] text-brick" : "bg-mint-light text-mint-dark";
  return (
    <Shell>
      {loading ? (
        <Spinner className="h-6 w-6 text-tide" />
      ) : (
        <div className="card w-full max-w-md animate-fade-up px-8 py-10 text-center">
          <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${toneCls}`}>
            <Icon name={icon} className="h-6 w-6" strokeWidth={2} />
          </span>
          <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 leading-relaxed text-slate2">{body}</p>
        </div>
      )}
    </Shell>
  );
}

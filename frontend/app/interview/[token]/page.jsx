"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import MicWave from "../../../components/MicWave";
import { api } from "../../../lib/api";
import { useVoiceInterview } from "../../../lib/useVoiceInterview";

const STATUS_TEXT = {
  connecting: "Connecting...",
  thinking: "One moment...",
  speaking: "Interviewer is speaking",
  listening: "Your turn. Speak when you're ready.",
};

export default function CandidateInterview() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [consent, setConsent] = useState(false);
  const { status, caption, level, error, start, end } = useVoiceInterview(token);

  useEffect(() => {
    api(`/public/interview/${token}/`, { auth: false })
      .then(setInfo)
      .catch(() => setLoadError("This interview link is not valid. Check the link you were sent."));
  }, [token]);

  if (loadError) return <Screen title="Link not valid" body={loadError} />;
  if (!info) return <Screen title="" body="" />;
  if (info.state === "completed") return <Screen title="Interview completed" body="You've already finished this interview. Thank you." />;
  if (info.state === "expired") return <Screen title="This link has expired" body="Ask the hiring team to send you a new interview link." />;

  const firstName = (info.candidate_name || "").split(" ")[0];

  if (status === "ended") {
    return <Screen title="Thank you, that's everything" body={`The hiring team at ${info.company_name} will review your interview and get back to you. You can close this tab.`} />;
  }

  if (status === "idle" || (status === "error" && !caption)) {
    return (
      <main className="flex min-h-screen flex-col items-center px-6 py-10 text-center">
        <div className="flex w-full flex-1 flex-col items-center justify-center">
          <h1 className="font-display text-4xl font-semibold sm:text-5xl">Hi {firstName}.</h1>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-slate2">
            This is a spoken interview for the {info.job_title} role at {info.company_name}. It takes about {info.max_minutes} minutes.
            Find a quiet spot, use headphones if you can, and speak naturally.
          </p>
          {error && <p role="alert" className="mt-6 max-w-md rounded-md bg-brick/10 px-4 py-3 text-sm text-brick">{error}</p>}
          <label className="mt-8 flex max-w-md cursor-pointer items-start gap-3 text-left text-sm text-slate2">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 flex-none rounded border-mist text-tide focus:ring-tide"
            />
            <span>
              I understand this is an AI-led interview: my voice is transcribed, and the transcript and an
              automated evaluation are shared with {info.company_name}.
            </span>
          </label>
          <button
            onClick={start}
            disabled={!consent}
            className="mt-6 rounded-full bg-tide px-8 py-3.5 text-lg font-medium text-white hover:bg-tide-dark disabled:cursor-not-allowed disabled:opacity-40"
          >
            Allow microphone and begin
          </button>
        </div>
        <PoweredBy />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center px-6 py-10">
      <div className="h-8" />
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        <MicWave status={status} level={level} />
        <p className="mt-2 text-sm text-slate2" aria-live="polite">
          {status === "error" ? "" : STATUS_TEXT[status]}
        </p>
        {error && <p role="alert" className="mt-4 max-w-md rounded-md bg-brick/10 px-4 py-3 text-center text-sm text-brick">{error}</p>}
        {caption && (
          <p className="mt-6 max-w-xl text-center text-lg leading-relaxed text-ink/80">{caption}</p>
        )}
      </div>
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={end}
          disabled={status === "error" || status === "connecting"}
          className="text-sm text-slate2 underline-offset-4 hover:text-ink hover:underline disabled:opacity-40"
        >
          End interview
        </button>
        <PoweredBy />
      </div>
    </main>
  );
}

function Screen({ title, body }) {
  return (
    <main className="flex min-h-screen flex-col items-center px-6 py-10 text-center">
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        {title && <h1 className="font-display text-4xl font-semibold">{title}</h1>}
        {body && <p className="mt-4 max-w-md text-lg leading-relaxed text-slate2">{body}</p>}
      </div>
      <PoweredBy />
    </main>
  );
}

function PoweredBy() {
  return <p className="mt-6 text-xs text-slate2/70">Powered by HirePlus</p>;
}

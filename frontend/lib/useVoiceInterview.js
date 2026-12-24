"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { WS_URL } from "./api";

// Voice-activity detection tuning. Raise SPEECH_THRESHOLD in noisy rooms.
const SPEECH_THRESHOLD = 0.035; // mic RMS level that counts as speech
const SILENCE_MS = 1400;        // silence that ends an answer
const MIN_SPEECH_MS = 450;      // shorter blips (coughs, clicks) are discarded
const MAX_UTTERANCE_MS = 90000; // hard cap on a single answer
const IDLE_RESTART_MS = 12000;  // recycle the recorder if nobody speaks
const NUDGE_AFTER_MS = 25000;   // silence after the AI's question before it checks in (once per question)

function pickMime() {
  if (typeof MediaRecorder === "undefined") return "";
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return options.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

/**
 * status: idle | connecting | thinking | speaking | listening | ended | error
 * Flow: the browser detects when the candidate stops talking, sends that one answer
 * as a binary blob, and the server replies with text + MP3 audio.
 */
export function useVoiceInterview(token) {
  const [status, _setStatus] = useState("idle");
  const [caption, setCaption] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");

  const statusRef = useRef("idle");
  const wsRef = useRef(null);
  const streamRef = useRef(null);
  const ctxRef = useRef(null);
  const analyserRef = useRef(null);
  const sampleRef = useRef(null);
  const recRef = useRef(null);
  const chunksRef = useRef([]);
  const rafRef = useRef(0);
  const audioRef = useRef(null);
  const endedRef = useRef(false);
  // Reply playback queue. Each item: { text, final, wantsAudio, audioBuffer }.
  // The server sends a reply as one or more chunks: an `ai_text` JSON message,
  // followed by that chunk's MP3 when has_audio is true.
  const queueRef = useRef([]);
  const playingRef = useRef(false);      // something is actually playing right now
  const replyCompleteRef = useRef(true); // last chunk of the current reply has arrived
  const pumpRef = useRef(null);
  const listenSinceRef = useRef(0);   // when the candidate was last handed the turn or last spoke
  const nudgedRef = useRef(false);    // a silence nudge was already sent for this question
  const vadRef = useRef({ speaking: false, speechStart: 0, lastVoice: 0, recStart: 0 });

  const setStatus = useCallback((s) => {
    statusRef.current = s;
    _setStatus(s);
  }, []);

  const cleanup = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    try {
      if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
    } catch { /* already stopped */ }
    recRef.current = null;
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (ctxRef.current) ctxRef.current.close().catch(() => {});
    ctxRef.current = null;
    analyserRef.current = null;
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    const ws = wsRef.current;
    wsRef.current = null; // lets ws.onclose know this close was intentional
    if (ws && ws.readyState < 2) ws.close();
  }, []);

  const beginRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    const mime = pickMime();
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunksRef.current = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunksRef.current.push(e.data); };
    rec.start(250);
    recRef.current = rec;
    const now = performance.now();
    vadRef.current = { speaking: false, speechStart: 0, lastVoice: now, recStart: now };
  }, []);

  /** Stop the recorder. send=true uploads the audio, send=false discards it and keeps listening. */
  const stopRecording = useCallback((send) => {
    const rec = recRef.current;
    if (!rec || rec.state === "inactive") return;
    recRef.current = null;
    const type = rec.mimeType || "audio/webm";
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      const ws = wsRef.current;
      if (send && ws && ws.readyState === WebSocket.OPEN && blob.size > 1500) {
        ws.send(blob);
      } else if (statusRef.current === "listening" || (send && statusRef.current === "thinking")) {
        setStatus("listening");
        beginRecording();
      }
    };
    rec.stop();
  }, [beginRecording, setStatus]);

  /** Throw away an in-progress recording without uploading it or re-arming the recorder. */
  const discardRecording = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    chunksRef.current = [];
    if (!rec || rec.state === "inactive") return;
    rec.ondataavailable = null;
    rec.onstop = null;
    try { rec.stop(); } catch { /* already stopped */ }
  }, []);

  // One animation-frame loop for the whole session: measures mic level and runs the VAD.
  const tick = useCallback(() => {
    rafRef.current = requestAnimationFrame(tick);
    const analyser = analyserRef.current;
    if (!analyser) return;
    if (!sampleRef.current) sampleRef.current = new Uint8Array(analyser.fftSize);
    const data = sampleRef.current;
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    setLevel((prev) => (Math.abs(prev - rms) > 0.008 ? rms : prev));

    if (statusRef.current !== "listening") return;
    const vad = vadRef.current;
    const now = performance.now();

    if (rms > SPEECH_THRESHOLD) {
      vad.lastVoice = now;
      listenSinceRef.current = now;
      if (!vad.speaking) { vad.speaking = true; vad.speechStart = now; }
    }

    if (vad.speaking) {
      const silentFor = now - vad.lastVoice;
      const total = now - vad.speechStart;
      if (silentFor > SILENCE_MS || total > MAX_UTTERANCE_MS) {
        if (vad.lastVoice - vad.speechStart >= MIN_SPEECH_MS) {
          nudgedRef.current = false; // a real answer: the next question may be nudged again
          setStatus("thinking");
          stopRecording(true);
        } else {
          stopRecording(false); // just a blip
        }
      }
    } else if (!nudgedRef.current && listenSinceRef.current && now - listenSinceRef.current > NUDGE_AFTER_MS) {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        nudgedRef.current = true;
        ws.send(JSON.stringify({ type: "nudge" }));
      }
    } else if (now - vad.recStart > IDLE_RESTART_MS) {
      stopRecording(false); // nobody spoke - recycle so the buffer stays small
    }
  }, [setStatus, stopRecording]);

  const afterReply = useCallback(() => {
    if (endedRef.current) {
      setStatus("ended");
      cleanup();
      return;
    }
    listenSinceRef.current = performance.now();
    setStatus("listening");
    beginRecording();
  }, [beginRecording, cleanup, setStatus]);

  // Plays queued chunks in order, one at a time.
  const pump = useCallback(() => {
    if (playingRef.current) return;
    const next = queueRef.current[0];
    if (!next) {
      // Queue drained: hand the turn back only once the whole reply has arrived.
      if (replyCompleteRef.current) afterReply();
      return;
    }
    if (next.wantsAudio && !next.audioBuffer) return; // MP3 still on its way
    queueRef.current.shift();
    playingRef.current = true;
    setStatus("speaking");
    setCaption(next.text);

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      playingRef.current = false;
      if (next.final) endedRef.current = true;
      pumpRef.current();
    };

    if (next.audioBuffer) {
      const url = URL.createObjectURL(new Blob([next.audioBuffer], { type: "audio/mpeg" }));
      const audio = new Audio(url);
      audioRef.current = audio;
      const onDone = () => { URL.revokeObjectURL(url); done(); };
      audio.onended = onDone;
      audio.onerror = onDone;
      audio.play().catch(onDone);
      return;
    }
    if (typeof window === "undefined" || !window.speechSynthesis) {
      done();
      return;
    }
    const u = new SpeechSynthesisUtterance(next.text);
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  }, [afterReply, setStatus]);

  pumpRef.current = pump;

  const handleMessage = useCallback((event) => {
    if (typeof event.data !== "string") {
      // Binary = MP3 for the oldest ai_text chunk still waiting for its audio.
      const waiting = queueRef.current.find((item) => item.wantsAudio && !item.audioBuffer);
      if (waiting) {
        waiting.audioBuffer = event.data;
      } else {
        queueRef.current.push({ text: "", final: false, wantsAudio: true, audioBuffer: event.data });
      }
      pump();
      return;
    }
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }

    switch (msg.type) {
      case "ai_text": {
        const index = typeof msg.chunk_index === "number" ? msg.chunk_index : 0;
        const count = typeof msg.chunk_count === "number" ? msg.chunk_count : 1;
        replyCompleteRef.current = index >= count - 1;
        queueRef.current.push({
          text: msg.text,
          final: !!msg.final,
          wantsAudio: !!msg.has_audio,
          audioBuffer: null,
        });
        // The AI is talking: drop any open recording (e.g. after a silence nudge) and keep
        // the VAD from re-arming while we wait for this chunk's audio.
        discardRecording();
        if (statusRef.current !== "speaking") setStatus("speaking");
        pump();
        break;
      }
      case "thinking":
        break;
      case "no_speech":
        if (statusRef.current === "thinking") {
          setCaption("Sorry, I didn't catch that. Could you say it again?");
          setStatus("listening");
          beginRecording();
        }
        break;
      case "ended":
        endedRef.current = true;
        if (!playingRef.current && queueRef.current.length === 0) {
          setStatus("ended");
          cleanup();
        }
        break;
      case "error":
        setError(msg.message || "Something went wrong.");
        setStatus("error");
        cleanup();
        break;
      default:
        break;
    }
  }, [beginRecording, cleanup, discardRecording, pump, setStatus]);

  const start = useCallback(async () => {
    setError("");
    endedRef.current = false;
    queueRef.current = [];
    playingRef.current = false;
    replyCompleteRef.current = true;
    nudgedRef.current = false;
    listenSinceRef.current = 0;
    try {
      setStatus("connecting");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      if (ctx.state === "suspended") await ctx.resume();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      analyserRef.current = analyser;

      const ws = new WebSocket(`${WS_URL}/ws/interview/${token}/`);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: "start" }));
        setStatus("thinking");
      };
      ws.onmessage = handleMessage;
      ws.onclose = () => {
        if (wsRef.current !== ws) return; // we closed it ourselves
        if (statusRef.current === "ended" || statusRef.current === "error") return;
        setError("The connection dropped. Refresh this page to continue where you left off.");
        setStatus("error");
        cleanup();
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (e) {
      cleanup();
      setError(
        e && e.name === "NotAllowedError"
          ? "Microphone access was blocked. Allow the microphone in your browser and try again."
          : "Could not start the microphone. Check that one is connected and try again."
      );
      setStatus("error");
    }
  }, [cleanup, handleMessage, setStatus, tick, token]);

  const end = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    setStatus("thinking"); // stops the VAD loop from re-arming the recorder
    stopRecording(false);
    ws.send(JSON.stringify({ type: "end" }));
  }, [setStatus, stopRecording]);

  useEffect(() => () => cleanup(), [cleanup]);

  return { status, caption, level, error, start, end };
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { WS_URL } from "./api";

// Voice-activity detection tuning. Raise SPEECH_THRESHOLD in noisy rooms.
const SPEECH_THRESHOLD = 0.035; // mic RMS level that counts as speech
const SILENCE_MS = 1400;        // silence that ends an answer
const MIN_SPEECH_MS = 450;      // shorter blips (coughs, clicks) are discarded
const MAX_UTTERANCE_MS = 90000; // hard cap on a single answer
const IDLE_RESTART_MS = 12000;  // recycle the recorder if nobody speaks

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
      if (!vad.speaking) { vad.speaking = true; vad.speechStart = now; }
    }

    if (vad.speaking) {
      const silentFor = now - vad.lastVoice;
      const total = now - vad.speechStart;
      if (silentFor > SILENCE_MS || total > MAX_UTTERANCE_MS) {
        if (vad.lastVoice - vad.speechStart >= MIN_SPEECH_MS) {
          setStatus("thinking");
          stopRecording(true);
        } else {
          stopRecording(false); // just a blip
        }
      }
    } else if (now - vad.recStart > IDLE_RESTART_MS) {
      stopRecording(false); // nobody spoke - recycle so the buffer stays small
    }
  }, [setStatus, stopRecording]);

  const afterSpeaking = useCallback(() => {
    if (endedRef.current) {
      setStatus("ended");
      cleanup();
      return;
    }
    setStatus("listening");
    beginRecording();
  }, [beginRecording, cleanup, setStatus]);

  const playAudio = useCallback((buffer) => {
    const url = URL.createObjectURL(new Blob([buffer], { type: "audio/mpeg" }));
    const audio = new Audio(url);
    audioRef.current = audio;
    setStatus("speaking");
    const done = () => { URL.revokeObjectURL(url); afterSpeaking(); };
    audio.onended = done;
    audio.onerror = done;
    audio.play().catch(done);
  }, [afterSpeaking, setStatus]);

  const speakFallback = useCallback((text) => {
    setStatus("speaking");
    if (typeof window === "undefined" || !window.speechSynthesis) return afterSpeaking();
    const u = new SpeechSynthesisUtterance(text);
    u.onend = afterSpeaking;
    u.onerror = afterSpeaking;
    window.speechSynthesis.speak(u);
  }, [afterSpeaking, setStatus]);

  const handleMessage = useCallback((event) => {
    if (typeof event.data !== "string") {
      playAudio(event.data); // binary = MP3 of the AI's reply
      return;
    }
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }

    switch (msg.type) {
      case "ai_text":
        setCaption(msg.text);
        if (!msg.has_audio) speakFallback(msg.text);
        break;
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
        if (statusRef.current !== "speaking") {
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
  }, [beginRecording, cleanup, playAudio, setStatus, speakFallback]);

  const start = useCallback(async () => {
    setError("");
    endedRef.current = false;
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

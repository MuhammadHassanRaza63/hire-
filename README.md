# Voice Screen - Autonomous AI Interviewer

HR pastes a job description and uploads a CV. The system creates a private, time-limited link. The candidate
opens it, talks to an AI interviewer that has read their CV, and HR gets a scored report.

```
Next.js (HR dashboard + candidate voice page)
        |  REST (DRF)                 |  WebSocket (Django Channels)
        v                             v
                Django backend (ASGI / Daphne)
                |  LangGraph agent  |  Groq Whisper (STT)  |  edge-tts (TTS)
                v
          PostgreSQL (SQLite for quick local runs)
```

## Quick start

### 1. Backend
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                     # then put your GROQ_API_KEY in .env

python manage.py makemigrations interviews
python manage.py migrate
python manage.py runserver                               # Daphne serves HTTP + WebSockets on :8000
```
Optional: `docker compose up -d` (from the project root) starts PostgreSQL and Redis. Then uncomment the
`DB_*` and `REDIS_URL` lines in `.env`.

### 2. Frontend
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev                                              # http://localhost:3000
```

### 3. Try it
1. Open http://localhost:3000, create an HR account.
2. Paste a JD, upload a text-based PDF CV, click **Create interview link**.
3. Open the link (use Chrome, allow the microphone) and talk.
4. Watch the status change on the dashboard; the report appears when the call ends.

## Test the agent without audio
```bash
cd backend
python -m agent.cli                 # sample JD + CV included
python -m agent.cli --jd jd.txt --cv cv.txt --name "Ali Khan" --questions 4
```
You type the answers in the terminal; at the end you get the JSON report.

## How a turn works
1. The browser detects when the candidate stops speaking (voice-activity detection on the mic level) and sends
   that one answer as a binary WebSocket message.
2. `consumers.py` transcribes it with Groq Whisper, runs one LangGraph turn, converts the reply to MP3 with
   edge-tts and sends text + audio back.
3. LangGraph (`agent/graph.py`): `decide` judges the answer (one LLM call) and routes to a follow-up, a
   clarification, the next topic, or the wrap-up. Guardrails (max follow-ups, time limit, last topic) are
   enforced in code, not by the model.
4. CV-vs-JD analysis and the question plan are computed when the link is created, so the greeting is instant.
5. When the call ends, the transcript is scored in the background and saved as an `Evaluation`.

## Project layout
```
backend/
  config/            settings, urls, asgi
  agent/             state, prompts, nodes, graph, evaluation, cli (framework-independent)
  interviews/        models, serializers, REST views, WebSocket consumer, services (CV parse, STT/TTS)
frontend/
  app/login, app/dashboard, app/dashboard/interviews/[id], app/interview/[token]
  lib/useVoiceInterview.js   mic capture, VAD, WebSocket, audio playback
  components/                MicWave, ScoreDial, StatusBadge, Nav
```

## REST API
| Method | Path | Purpose |
|---|---|---|
| POST | /api/auth/register/, /api/auth/login/ | HR account + token |
| GET/POST | /api/interviews/ | list / create (multipart: job_title, jd_text, candidate_name, cv, ...) |
| GET/DELETE | /api/interviews/{id}/ | detail with transcript + evaluation |
| POST | /api/interviews/{id}/evaluate/ | (re)score, e.g. after a dropped call |
| GET | /api/jobs/ | previous jobs for reuse |
| GET | /api/public/interview/{token}/ | candidate link status (no auth) |
| WS | /ws/interview/{token}/ | the live interview |

## Things to know before production
- **Not load-tested.** Written to run as-is, but run through a real call first and tune the VAD constants at the
  top of `useVoiceInterview.js` (`SPEECH_THRESHOLD`, `SILENCE_MS`) for your microphones and rooms.
- **Latency.** Each turn is STT -> LLM -> TTS in sequence (typically 2-4 s). The next step to speed it up is
  streaming the LLM output and synthesising sentence by sentence.
- **Use Redis** (`REDIS_URL`) and run more than one worker only with the Redis channel layer. Serve over HTTPS/WSS:
  browsers only allow microphone access on HTTPS (localhost is exempt).
- **Auth** uses DRF tokens in localStorage - fine for an MVP; move to httpOnly cookies or JWT with refresh for production.
- **Privacy.** CVs and recordings-as-text are personal data. Uploaded CVs are stored in `backend/media/` and are
  not served over HTTP. Add a retention policy and a consent line that fits your jurisdiction.
- **Hiring decisions.** The AI report is decision support; keep a human in the loop and audit it for bias.
- edge-tts uses an unofficial endpoint; switch `speech.synthesize` to Azure TTS for a production SLA.

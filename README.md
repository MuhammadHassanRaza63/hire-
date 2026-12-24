# HirePlus - Autonomous AI Interviewer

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
| POST | /api/interviews/{id}/extend/ | push the link expiry forward (`hours`), optionally re-email it (`send_email`) |
| GET | /api/jobs/ | previous jobs for reuse |
| GET | /api/public/interview/{token}/ | candidate link status (no auth) |
| WS | /ws/interview/{token}/ | the live interview |

## Tests
```bash
cd backend
python manage.py test interviews
```
Covers the email flow, CV validation, CV file cleanup and retention purge, login throttling, link extension,
agent guardrails and LLM-outage fallbacks, TTS chunking/retry, and the WebSocket consumer (origin check,
one live tab per interview, audio size limit, silence nudge). No network or API key is needed.

## Production deployment
```bash
cp .env.production.example .env.production      # fill in every value
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```
- Runs PostgreSQL, Redis, the Django backend (Daphne, migrations on start) and the Next.js frontend. Both app
  ports bind to 127.0.0.1: put a TLS reverse proxy (Caddy, nginx, a cloud load balancer) in front and route
  `api.example.com` to :8000 (including WebSocket upgrades) and `hireplus.example.com` to :3000.
- `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL` are baked into the frontend at build time; rebuild after changing them.
- With `DJANGO_DEBUG=False` the backend refuses to start without a strong `DJANGO_SECRET_KEY` and a `GROQ_API_KEY`,
  and turns on secure cookies, HTTPS redirect and security headers. Raise `SECURE_HSTS_SECONDS` once HTTPS works.
- **Data retention:** schedule `python manage.py purge_old_data` daily (e.g.
  `docker compose -f docker-compose.prod.yml exec backend python manage.py purge_old_data`). It deletes candidates,
  their CV files, transcripts and reports older than `DATA_RETENTION_DAYS` (default 180). `--dry-run` previews.

## Security and reliability built in
- Rate limits: 10/min per IP on login and register, 30/hour per HR user on interview creation, plus global
  anon/user limits (all configurable via `THROTTLE_*` env vars).
- WebSockets are only accepted from the frontend origin; a second tab on the same link takes over and the old one
  is closed; spoken answers over 8 MB are refused.
- CVs must be real PDFs (checked by file signature, max 8 MB, max 20 pages), are stored under random names, and
  are deleted from disk with the candidate.
- Whisper gets a vocabulary hint from the JD skills; TTS calls are time-boxed and retried; if the LLM fails the
  interviewer falls back to the planned question or a standard closing instead of dropping the call.
- After 25 s of silence the interviewer checks in once per question.

## Things to know before production
- **Not load-tested.** Written to run as-is, but run through a real call first and tune the VAD constants at the
  top of `useVoiceInterview.js` (`SPEECH_THRESHOLD`, `SILENCE_MS`) for your microphones and rooms.
- **Latency.** Each turn is STT -> LLM -> TTS. Replies are synthesised and played sentence group by sentence group,
  so the first audio starts before the whole reply is synthesised. Streaming the LLM output itself is the next step.
- **Use Redis** (`REDIS_URL`) and run more than one worker only with the Redis channel layer. Serve over HTTPS/WSS:
  browsers only allow microphone access on HTTPS (localhost is exempt).
- **Auth** uses DRF tokens in localStorage - fine for an MVP; move to httpOnly cookies or JWT with refresh for production.
- **Privacy.** CVs and recordings-as-text are personal data. Uploaded CVs are stored in `backend/media/` and are
  not served over HTTP. Tune `DATA_RETENTION_DAYS` and the consent line to fit your jurisdiction.
- **Hiring decisions.** The AI report is decision support; keep a human in the loop and audit it for bias.
- edge-tts uses an unofficial endpoint; switch `speech.synthesize` to Azure TTS for a production SLA.

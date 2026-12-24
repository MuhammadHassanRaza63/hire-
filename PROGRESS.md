# Progress

| Phase | Status | Notes |
| --- | --- | --- |
| 0 - Rename to HirePlus | DONE | |
| 1 - Consent + email | DONE | Tests in `backend/interviews/tests/test_notify.py`. |
| 2 - Lower latency | DONE (needs a live check) | Sentence-group TTS chunks, ordered playback queue in `useVoiceInterview.js`. Verify in Chrome: greeting plays, long replies play in order, mic opens only after the reply, call ends after the last line. |
| 3 - Reliability / quality | DONE | Silence nudge (25 s, once per question), Whisper vocabulary prompt from JD skills, TTS timeout + retry, STT client retries, LLM-outage fallbacks in `ask_question` / `wrap_up`, agent guardrail tests. |
| 4 - HR features | PARTIAL | Done: extend expiry + re-send email (`POST /api/interviews/{id}/extend/`, report page), copy link, PDF export via print. Not done: side-by-side score comparison of candidates. |
| 5 - Security / privacy | DONE | Throttling, WebSocket origin check, one live session per interview, audio size cap, CV signature/page checks, random CV filenames, CV file deleted with candidate, `purge_old_data` command, production boot guard + security headers, HTTP client logs silenced. |
| 6 - Deployment | DONE (not run in production) | `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.prod.yml`, `.env.production.example`, README section. |

## Known remaining items
- Candidate comparison view on the dashboard.
- HR auth token is still kept in `localStorage`; moving to httpOnly cookies needs CSRF handling on the API.
- Streaming LLM output (token-level) for even lower latency.
- Evaluation runs as an in-process asyncio task; if the server restarts mid-scoring, HR must click "Score again".

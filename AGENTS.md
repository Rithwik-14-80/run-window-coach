# Project Rules
- OS: Windows PowerShell. Backend: Python 3.11+ with `google-adk` + FastAPI. Frontend: React + Vite + Tailwind CSS v4 (`@tailwindcss/vite`) + `motion` (`motion/react`) + `lucide-react`.
- Prefer direct execution and concise code diffs over long planning essays.
- Keep `run_coach/agent.py` compatible with both `adk web` and `backend/server.py`.
- Use Python stdlib (`urllib.request`, `urllib.parse`, `json`) for Open-Meteo HTTP calls; no extra weather API keys.
- Never hardcode, print, read, or commit real secrets from `.env`.
- Never pass deprecated `temperature`, `top_p`, or `top_k` parameters to Gemini 3.5+ models.
- Clean up unused boilerplate; keep UI animations lightweight (CSS 3D transforms + Motion, no heavy WebGL/Three.js).
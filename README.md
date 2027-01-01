# Outdoor Workout & Run Window Coach

Set your Google AI Studio API key in `run_coach/.env` (`GOOGLE_API_KEY=...`).

## Start Backend (PowerShell)

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn backend.server:app --reload --port 8000
```

## Start Frontend (PowerShell)

```powershell
cd frontend
npm run dev
```

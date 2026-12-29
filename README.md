# ALL IN ONE CREATIVE STUDIO

Mobile-first PWA starter with a secure FastAPI backend, Hugging Face integration points,
prompt clarification gate, scene planning, resumable job records, and FFmpeg assembly.

## Important honesty note
This is a working foundation, not a claim that every media model is already connected.
Hugging Face Spaces are not interchangeable: each Space has its own inputs, outputs,
queue behavior, and usage limits. Configure and test a compatible Space for each task
before enabling that capability in production.

## Requirements
- Python 3.11+
- Node.js 20+
- FFmpeg installed on the server
- A Hugging Face access token stored only on the server (never in frontend code)

## Backend
```bash
cd backend
python -m venv .venv
# activate the environment
pip install -r requirements.txt
cp .env.example .env
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

Set `HF_TOKEN` in `.env`. Configure model Space IDs only after verifying their
current API schemas. Example placeholders are intentionally blank.

## Frontend
```bash
cd frontend
npm install
npm run dev
```
Set `VITE_API_BASE=http://localhost:8000` in `frontend/.env.local` if needed.

## User-intent policy
The planner does not invent creative details. The `/api/clarify` endpoint uses a
conservative required-field checklist and asks the user for missing essentials.
For reliable production use, connect a tested instruction-following model to the
planner and validate its questions before generation.

## Long video pipeline
1. Clarify required creative details.
2. Produce a scene plan that preserves the user's prompt and constraints.
3. Generate each scene clip through a configured video Space.
4. Save each completed clip and job state.
5. Assemble clips in scene order with FFmpeg.
6. Resume from completed scenes after interruption.

The current `/api/assemble` endpoint concatenates supplied server-side clip paths.
Do not expose arbitrary filesystem paths to untrusted clients in production.

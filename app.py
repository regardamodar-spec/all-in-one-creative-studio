import os, json, uuid, shutil, subprocess
from pathlib import Path
from typing import Optional, Any
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()
BASE = Path(__file__).parent
DATA = BASE / "data"
UPLOADS = DATA / "uploads"
OUTPUTS = DATA / "outputs"
JOBS = DATA / "jobs"
for p in (UPLOADS, OUTPUTS, JOBS):
    p.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="ALL IN ONE CREATIVE STUDIO API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)

class ClarifyRequest(BaseModel):
    prompt: str = Field(min_length=1)
    task: str = Field(description="image, video, music, voice, enhancement")
    supplied_media: list[str] = []

class ScenePlanRequest(BaseModel):
    prompt: str
    duration_seconds: int = Field(gt=0, le=86400)
    clip_seconds: int = Field(default=5, ge=1, le=20)
    answers: dict[str, str] = {}
    constraints: dict[str, Any] = {}

class JobUpdate(BaseModel):
    job_id: str
    completed_scene_ids: list[str] = []
    status: str = "running"

def save_job(job_id: str, data: dict):
    (JOBS / f"{job_id}.json").write_text(json.dumps(data, indent=2), encoding="utf-8")

def load_job(job_id: str):
    path = JOBS / f"{job_id}.json"
    if not path.exists():
        raise HTTPException(404, "Job not found")
    return json.loads(path.read_text(encoding="utf-8"))

@app.get("/api/health")
def health():
    return {"status": "ok", "app": "ALL IN ONE CREATIVE STUDIO",
            "configured": {
                "image": bool(os.getenv("HF_IMAGE_SPACE")),
                "video": bool(os.getenv("HF_VIDEO_SPACE")),
                "music": bool(os.getenv("HF_MUSIC_SPACE")),
                "voice": bool(os.getenv("HF_TTS_SPACE")),
                "enhancement": bool(os.getenv("HF_ENHANCE_SPACE"))
            }}

@app.post("/api/upload")
async def upload(files: list[UploadFile] = File(...)):
    saved = []
    for f in files:
        suffix = Path(f.filename or "").suffix[:12]
        safe_name = f"{uuid.uuid4().hex}{suffix}"
        target = UPLOADS / safe_name
        size = 0
        with target.open("wb") as out:
            while chunk := await f.read(1024 * 1024):
                size += len(chunk)
                if size > 500 * 1024 * 1024:
                    target.unlink(missing_ok=True)
                    raise HTTPException(413, "Each upload must be 500 MB or smaller")
                out.write(chunk)
        saved.append({"id": safe_name, "name": f.filename, "bytes": size})
    return {"files": saved}

@app.post("/api/clarify")
def clarify(req: ClarifyRequest):
    """
    Conservative rule-based gate. It asks only when a core choice is absent.
    It deliberately does not fill creative gaps with invented assumptions.
    """
    p = req.prompt.lower()
    questions = []
    if req.task == "video":
        if not any(x in p for x in ["duration", "minute", "minutes", "second", "seconds", "hour", "hours"]):
            questions.append("What should the total video duration be?")
        if not any(x in p for x in ["animation", "animated", "realistic", "cinematic", "3d", "2d", "documentary"]):
            questions.append("What visual style should the video use?")
        if not any(x in p for x in ["voiceover", "narration", "voiceless", "no voice", "silent"]):
            questions.append("Should the video have narration, or should it be voiceless?")
        if not any(x in p for x in ["music", "soundtrack", "no music", "silent"]):
            questions.append("Do you want background music or no music?")
        if not any(x in p for x in ["language", "hindi", "english", "spanish", "tamil"]):
            questions.append("Which language should any spoken content use?")
    elif req.task == "image":
        if not any(x in p for x in ["portrait", "landscape", "square", "16:9", "9:16", "4:5", "1:1"]):
            questions.append("What image aspect ratio or orientation do you want?")
        if not any(x in p for x in ["realistic", "photorealistic", "illustration", "anime", "3d", "watercolor", "oil painting"]):
            questions.append("What visual style should the image use?")
    elif req.task == "music":
        if not any(x in p for x in ["instrumental", "with lyrics", "vocals", "no vocals"]):
            questions.append("Should the music be instrumental or include vocals?")
        if not any(x in p for x in ["genre", "pop", "rock", "classical", "jazz", "lofi", "hip-hop", "electronic"]):
            questions.append("Which music genre or style do you want?")
    elif req.task == "voice":
        if not any(x in p for x in ["male", "female", "neutral", "voice style", "narrator"]):
            questions.append("What kind of voice should be used?")
        if not any(x in p for x in ["hindi", "english", "spanish", "language"]):
            questions.append("Which language should the voice use?")
    elif req.task == "enhancement":
        if not any(x in p for x in ["upscale", "resolution", "denoise", "stabilize", "restore", "sharpen", "enhance"]):
            questions.append("What kind of enhancement do you want?")
    return {"ready": len(questions) == 0, "questions": questions,
            "policy": "No creative assumptions are added. Answer missing required questions before generation."}

@app.post("/api/plan-scenes")
def plan_scenes(req: ScenePlanRequest):
    # Duration is divided into clips. Scene descriptions are NOT fabricated here.
    # Each scene is a placeholder for the user's approved script/scene descriptions.
    count = (req.duration_seconds + req.clip_seconds - 1) // req.clip_seconds
    job_id = uuid.uuid4().hex
    scenes = []
    for i in range(count):
        start = i * req.clip_seconds
        length = min(req.clip_seconds, req.duration_seconds - start)
        scenes.append({
            "id": f"scene-{i+1:04d}", "number": i+1,
            "start_seconds": start, "duration_seconds": length,
            "description": None, "status": "awaiting_scene_description",
            "clip_file": None
        })
    data = {"job_id": job_id, "prompt": req.prompt, "duration_seconds": req.duration_seconds,
            "clip_seconds": req.clip_seconds, "answers": req.answers,
            "constraints": req.constraints, "scenes": scenes, "status": "planning"}
    save_job(job_id, data)
    return data

@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    return load_job(job_id)

@app.post("/api/jobs/{job_id}/scene-description")
def set_scene_description(job_id: str, payload: dict):
    data = load_job(job_id)
    scene_id = payload.get("scene_id")
    description = (payload.get("description") or "").strip()
    if not description:
        raise HTTPException(400, "Scene description is required")
    for scene in data["scenes"]:
        if scene["id"] == scene_id:
            scene["description"] = description
            scene["status"] = "ready"
            save_job(job_id, data)
            return scene
    raise HTTPException(404, "Scene not found")

@app.post("/api/assemble")
def assemble(payload: dict):
    """
    Internal trusted-server operation. `clip_paths` must be generated server-side
    and belong to this app's output directory. Production should accept clip IDs,
    not arbitrary paths.
    """
    paths = [Path(p).resolve() for p in payload.get("clip_paths", [])]
    if not paths:
        raise HTTPException(400, "No clips supplied")
    for p in paths:
        if OUTPUTS.resolve() not in p.parents or not p.is_file():
            raise HTTPException(400, "Invalid clip reference")
    job_id = uuid.uuid4().hex
    listing = OUTPUTS / f"{job_id}_concat.txt"
    listing.write_text("".join(f"file '{p.as_posix()}'\n" for p in paths), encoding="utf-8")
    target = OUTPUTS / f"{job_id}.mp4"
    try:
        subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i",
                        str(listing), "-c:v", "libx264", "-c:a", "aac", str(target)],
                       check=True, capture_output=True, text=True)
    except FileNotFoundError:
        raise HTTPException(503, "FFmpeg is not installed on the server")
    except subprocess.CalledProcessError as e:
        raise HTTPException(500, f"FFmpeg assembly failed: {e.stderr[-1200:]}")
    finally:
        listing.unlink(missing_ok=True)
    return {"status": "assembled", "file": target.name}

@app.post("/api/hf/space-call")
async def hf_space_call(payload: dict):
    """
    Generic Gradio Space adapter. It requires an explicitly configured task Space
    and verified API endpoint. The browser never receives HF_TOKEN.
    """
    task = payload.get("task")
    api_name = payload.get("api_name")
    data = payload.get("data", [])
    env_key = {"image":"HF_IMAGE_SPACE", "video":"HF_VIDEO_SPACE",
               "music":"HF_MUSIC_SPACE", "voice":"HF_TTS_SPACE",
               "enhancement":"HF_ENHANCE_SPACE"}.get(task)
    if not env_key:
        raise HTTPException(400, "Unsupported task")
    space = os.getenv(env_key)
    token = os.getenv("HF_TOKEN")
    if not space or not token:
        raise HTTPException(503, f"{task} model is not configured yet")
    if not api_name:
        raise HTTPException(400, "Verified Space API endpoint name is required")
    try:
        from gradio_client import Client
        client = Client(space, hf_token=token)
        result = client.predict(*data, api_name=api_name)
        return {"status": "completed", "result": result}
    except Exception as e:
        raise HTTPException(502, f"Hugging Face Space request failed: {str(e)[:500]}")

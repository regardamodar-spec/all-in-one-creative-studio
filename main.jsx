import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Sparkles, Image, Video, Music, Mic, Wand2,
  Upload, Loader2, Send, AlertCircle, KeyRound, Settings, Trash2
} from "lucide-react";
import "./style.css";

const STORAGE_KEY = "creative_studio_setup_v1";

const DEFAULT_CONFIG = {
  setupCompleted: false,
  apiBase: import.meta.env.VITE_API_BASE || "",
  hfToken: "",
  hfImageSpace: "",
  hfVideoSpace: "",
  hfMusicSpace: "",
  hfVoiceSpace: "",
  hfEnhanceSpace: "",
  apiName: "/predict",
};

const MODES = [
  { id: "video", label: "Video", icon: Video },
  { id: "image", label: "Image", icon: Image },
  { id: "music", label: "Music", icon: Music },
  { id: "voice", label: "Voice", icon: Mic },
  { id: "enhancement", label: "Enhance", icon: Wand2 },
];

function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function App() {
  const [cfg, setCfg] = useState(loadConfig);
  const [showSetup, setShowSetup] = useState(() => !loadConfig().setupCompleted);
  const [online, setOnline] = useState(false);
  const [mode, setMode] = useState("video");
  const [prompt, setPrompt] = useState("");
  const [duration, setDuration] = useState(30);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [plan, setPlan] = useState(null);

  const apiBase = (cfg.apiBase || "").replace(/\/+$/, "");

  useEffect(() => {
    if (!apiBase) {
      setOnline(false);
      return;
    }
    fetch(`${apiBase}/api/health`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => setOnline(true))
      .catch(() => setOnline(false));
  }, [apiBase]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  function saveSetup(e) {
    e.preventDefault();
    setError("");
    if (!cfg.hfToken.trim()) {
      setError("Pehle apna Hugging Face Token daalo.");
      return;
    }
    const updated = { ...cfg, setupCompleted: true };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setCfg(updated);
    setShowSetup(false);
    setNotice("Keys aur tokens save ho gaye. Ab studio continue hai.");
  }

  function clearSetup() {
    localStorage.removeItem(STORAGE_KEY);
    setCfg(DEFAULT_CONFIG);
    setShowSetup(true);
    setNotice("");
    setError("");
  }

  function spaceForMode(m) {
    return {
      image: cfg.hfImageSpace,
      video: cfg.hfVideoSpace,
      music: cfg.hfMusicSpace,
      voice: cfg.hfVoiceSpace,
      enhancement: cfg.hfEnhanceSpace,
    }[m] || "";
  }

  async function handleClarify() {
    setError("");
    setNotice("");
    setQuestions([]);
    setPlan(null);
    if (!prompt.trim()) {
      setError("Pehle prompt likho.");
      return;
    }
    if (!apiBase) {
      setError("Setup mein Backend API URL daalo.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/clarify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, task: mode, supplied_media: files.map((f) => f.name) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Clarify failed");
      if (data.ready) {
        await createScenePlan({});
      } else {
        setQuestions(data.questions || []);
      }
    } catch (e) {
      setError(e.message || "Backend se connect nahi ho paya.");
    } finally {
      setLoading(false);
    }
  }

  async function createScenePlan(finalAnswers) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${apiBase}/api/plan-scenes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          duration_seconds: Number(duration) || 10,
          clip_seconds: 5,
          answers: finalAnswers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Scene plan failed");
      setPlan(data);
    } catch (e) {
      setError(e.message || "Plan create nahi ho paya.");
    } finally {
      setLoading(false);
    }
  }

  async function runDirectSpace() {
    setError("");
    setNotice("");
    const space = spaceForMode(mode);
    if (!apiBase) return setError("Backend API URL missing hai.");
    if (!space) return setError(`${mode} ke liye Space ID setup mein daalo.`);
    if (!prompt.trim()) return setError("Prompt likho.");
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/hf/space-call`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-HF-Token": cfg.hfToken,
        },
        body: JSON.stringify({
          task: mode,
          space_override: space,
          api_name: cfg.apiName || "/predict",
          data: [prompt],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Space call failed");
      setNotice("Completed: " + JSON.stringify(data.result).slice(0, 300));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header>
        <div className="brand">
          <div className="logo"><Sparkles size={20} color="#fff" /></div>
          <div>
            <b>ALL IN ONE</b>
            <span>CREATIVE STUDIO</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div className="status">
            <i className={online ? "online" : ""} />
            {online ? "API Connected" : "API Offline"}
          </div>
          <button className="secondary" onClick={() => setShowSetup((v) => !v)}>
            <Settings size={14} /> Keys
          </button>
        </div>
      </header>

      {showSetup ? (
        <form className="panel" onSubmit={saveSetup}>
          <div className="section-title">
            First-Time Setup <span>Keys & Tokens</span>
          </div>
          <p className="muted">
            Pehli baar open karne par apni keys aur tokens yahan save karo. Ye isi device ke browser storage mein rahenge; agla open seedha studio kholega.
          </p>

          <div className="setup-grid">
            <div>
              <label className="field-label">HUGGING FACE TOKEN *</label>
              <input
                className="setup-input"
                type="password"
                placeholder="hf_..."
                value={cfg.hfToken}
                onChange={(e) => setCfg({ ...cfg, hfToken: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">BACKEND API URL (OPTIONAL)</label>
              <input
                className="setup-input"
                type="url"
                placeholder="https://your-backend.hf.space"
                value={cfg.apiBase}
                onChange={(e) => setCfg({ ...cfg, apiBase: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">IMAGE SPACE</label>
              <input
                className="setup-input"
                placeholder="owner/image-space"
                value={cfg.hfImageSpace}
                onChange={(e) => setCfg({ ...cfg, hfImageSpace: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">VIDEO SPACE</label>
              <input
                className="setup-input"
                placeholder="owner/video-space"
                value={cfg.hfVideoSpace}
                onChange={(e) => setCfg({ ...cfg, hfVideoSpace: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">MUSIC SPACE</label>
              <input
                className="setup-input"
                placeholder="owner/music-space"
                value={cfg.hfMusicSpace}
                onChange={(e) => setCfg({ ...cfg, hfMusicSpace: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">VOICE / TTS SPACE</label>
              <input
                className="setup-input"
                placeholder="owner/tts-space"
                value={cfg.hfVoiceSpace}
                onChange={(e) => setCfg({ ...cfg, hfVoiceSpace: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">ENHANCE SPACE</label>
              <input
                className="setup-input"
                placeholder="owner/enhance-space"
                value={cfg.hfEnhanceSpace}
                onChange={(e) => setCfg({ ...cfg, hfEnhanceSpace: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">DEFAULT API ENDPOINT</label>
              <input
                className="setup-input"
                placeholder="/predict"
                value={cfg.apiName}
                onChange={(e) => setCfg({ ...cfg, apiName: e.target.value })}
              />
            </div>
          </div>

          <div className="row-actions">
            <button className="primary" type="submit">
              <KeyRound size={16} /> Save & Continue
            </button>
            <button className="secondary" type="button" onClick={clearSetup}>
              <Trash2 size={14} /> Reset Keys
            </button>
          </div>
          {error && <p className="error">{error}</p>}
        </form>
      ) : (
        <>
          <section className="hero">
            <div className="eyebrow"><Sparkles size={13} /> MOBILE-FIRST STUDIO</div>
            <h1>Build <em>everything</em> in one place.</h1>
            <p>Clarify creative details, plan long-form scenes, and run your configured Spaces.</p>
          </section>

          <div className="panel">
            <div className="section-title">
              Create <span>{mode.toUpperCase()}</span>
            </div>

            <div className="modes">
              {MODES.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    className={`mode ${mode === m.id ? "active" : ""}`}
                    onClick={() => { setMode(m.id); setQuestions([]); setPlan(null); }}
                  >
                    <Icon size={18} />
                    {m.label}
                  </button>
                );
              })}
            </div>

            <label className="field-label">PROMPT</label>
            <textarea
              placeholder="Describe what you want to create..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />

            {mode === "video" && (
              <div className="duration">
                <span>Total duration (seconds)</span>
                <input type="number" min="5" max="86400" value={duration} onChange={(e) => setDuration(e.target.value)} />
              </div>
            )}

            <label className="upload">
              <Upload size={16} />
              <span>Upload reference media (optional)</span>
              <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
            </label>
            {files.length > 0 && <div className="filelist">{files.map((f) => f.name).join(", ")}</div>}

            <button className="primary" onClick={handleClarify} disabled={loading}>
              {loading ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
              {loading ? "Checking..." : "Check & Plan"}
            </button>

            <div className="row-actions">
              <button className="secondary" type="button" onClick={runDirectSpace} disabled={loading}>
                Run {mode.toUpperCase()} Space with Saved Token
              </button>
            </div>

            {error && <p className="error">{error}</p>}
            {notice && <p className="ok">{notice}</p>}
          </div>

          {questions.length > 0 && (
            <div className="panel questions">
              <div className="section-title">Clarification <span>{questions.length} needed</span></div>
              {questions.map((q) => (
                <label className="question" key={q}>
                  {q}
                  <input type="text" value={answers[q] || ""} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} />
                </label>
              ))}
              <button className="primary" onClick={() => createScenePlan(answers)} disabled={loading}>
                Generate Scene Plan
              </button>
            </div>
          )}

          {plan && (
            <div className="panel">
              <div className="section-title">Scene Plan <span>{plan.scenes.length} clips</span></div>
              {plan.scenes.map((s) => (
                <div className="scene" key={s.id}>
                  <strong>Scene {s.number}</strong>
                  <small>{s.duration_seconds}s</small>
                  <span>{s.description || "Awaiting description"}</span>
                </div>
              ))}
            </div>
          )}

          {!online && (
            <div className="notice">
              <AlertCircle size={18} />
              <div>
                <strong>Backend offline ya URL set nahi hai</strong>
                <p>Upar <b>Keys</b> button dabakar Backend API URL aur HF Token check karo.</p>
              </div>
            </div>
          )}
        </>
      )}

      <footer>
        <b>ALL IN ONE CREATIVE STUDIO</b>
        <span>First-Run Keys Setup • v0.3.0</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);

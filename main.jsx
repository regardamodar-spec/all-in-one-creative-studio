import React, {useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import {Image, Video, Music2, Mic2, WandSparkles, Clapperboard, Upload, Sparkles, CircleHelp, LoaderCircle, Download, Menu} from "lucide-react";
import "./style.css";

const API = import.meta.env.VITE_API_BASE || "http://localhost:8000";
const modes = [
  ["image","Generate image",Image],["video","Generate video",Video],
  ["music","Create music",Music2],["voice","Generate voice",Mic2],
  ["enhancement","Enhance media",WandSparkles]
];

function App(){
  const [task,setTask]=useState("video"), [prompt,setPrompt]=useState("");
  const [files,setFiles]=useState([]), [questions,setQuestions]=useState([]);
  const [answers,setAnswers]=useState({}), [status,setStatus]=useState("Checking backend…");
  const [busy,setBusy]=useState(false), [job,setJob]=useState(null), [duration,setDuration]=useState("60");
  const [health,setHealth]=useState(null), [error,setError]=useState("");

  useEffect(()=>{fetch(`${API}/api/health`).then(r=>r.json()).then(d=>{setHealth(d);setStatus("Backend connected")}).catch(()=>setStatus("Backend not connected — start the API server"))},[]);

  async function checkPrompt(){
    setError(""); setQuestions([]); setAnswers({});
    if(!prompt.trim()){setError("Please enter your prompt first.");return}
    setBusy(true);
    try{
      const r=await fetch(`${API}/api/clarify`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt,task,supplied_media:files.map(f=>f.name)})});
      const d=await r.json(); if(!r.ok)throw new Error(d.detail||"Could not check prompt");
      if(d.questions?.length){setQuestions(d.questions);setStatus("Waiting for your answers");}
      else setStatus("Required details appear complete. Model connection still needs configuration.");
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function uploadFiles(){
    if(!files.length)return [];
    const fd=new FormData(); files.forEach(f=>fd.append("files",f));
    const r=await fetch(`${API}/api/upload`,{method:"POST",body:fd});
    const d=await r.json(); if(!r.ok)throw new Error(d.detail||"Upload failed"); return d.files;
  }
  async function createPlan(){
    setBusy(true);setError("");
    try{
      const uploaded=await uploadFiles();
      const seconds=Math.max(1,Math.min(86400,Number(duration)||60));
      const r=await fetch(`${API}/api/plan-scenes`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt,duration_seconds:seconds,clip_seconds:5,answers,constraints:{uploaded_files:uploaded}})});
      const d=await r.json();if(!r.ok)throw new Error(d.detail||"Planning failed");
      setJob(d);setStatus("Scene plan created — scene descriptions and model connections are still required before rendering.");
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }

  return <div className="app">
    <header><div className="brand"><div className="logo"><Sparkles size={21}/></div><div><b>ALL IN ONE</b><span>CREATIVE STUDIO</span></div></div><div className="status"><i className={health?"online":""}/>{status}</div></header>
    <main>
      <section className="hero"><div className="eyebrow"><Sparkles size={14}/> YOUR CREATIVE WORKSPACE</div><h1>What do you want<br/><em>to create today?</em></h1><p>Bring your idea, text, image, video or audio. You stay in control of every creative decision.</p></section>
      <section className="panel">
        <div className="section-title">Choose your creation <span>01</span></div>
        <div className="modes">{modes.map(([id,label,Icon])=><button key={id} className={task===id?"mode active":"mode"} onClick={()=>{setTask(id);setQuestions([]);setJob(null)}}><Icon size={20}/><span>{label}</span></button>)}</div>
        <label className="field-label">YOUR PROMPT</label>
        <textarea value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Describe exactly what you want. The studio will ask before assuming any missing creative details."/>
        {task==="video"&&<div className="duration"><label>Requested total video duration (seconds)</label><input value={duration} onChange={e=>setDuration(e.target.value)} inputMode="numeric"/></div>}
        <label className="upload"><Upload size={18}/><span>Add image, video or audio files</span><input type="file" multiple accept="image/*,video/*,audio/*" onChange={e=>setFiles(Array.from(e.target.files||[]))}/></label>
        {files.length>0&&<div className="filelist">{files.map((f,i)=><div key={i}>{f.name}</div>)}</div>}
        <button className="primary" disabled={busy||!health} onClick={checkPrompt}>{busy?<LoaderCircle className="spin"/>:<CircleHelp size={18}/>} Check prompt and ask missing questions</button>
        {error&&<p className="error">{error}</p>}
      </section>
      {questions.length>0&&<section className="panel questions"><div className="section-title">We need your instructions <span>02</span></div><p>Nothing will be assumed. Please answer these questions before continuing.</p>{questions.map((q,i)=><label className="question" key={i}>{q}<input value={answers[q]||""} onChange={e=>setAnswers(a=>({...a,[q]:e.target.value}))} placeholder="Your answer"/></label>)}<button className="primary" disabled={questions.some(q=>!answers[q]?.trim())||busy} onClick={createPlan}>Create scene plan</button></section>}
      {job&&<section className="panel"><div className="section-title">Scene plan <span>{job.scenes.length} scenes</span></div><p className="muted">This is a planning record, not a rendered video. Each scene still needs an approved description and a connected generation model.</p>{job.scenes.slice(0,12).map(s=><div className="scene" key={s.id}><b>Scene {s.number}</b><span>{s.duration_seconds}s</span><small>Awaiting scene description</small></div>)}{job.scenes.length>12&&<p className="muted">…and {job.scenes.length-12} more scenes.</p>}</section>}
      <section className="notice"><Clapperboard size={18}/><div><b>Honest generation status</b><p>Model spaces are not pre-connected in this starter. Configure verified Hugging Face Spaces and their API schemas on the server before enabling real generation.</p></div></section>
    </main>
    <footer>ALL IN ONE CREATIVE STUDIO <span>Built around your instructions.</span></footer>
  </div>
}
createRoot(document.getElementById("root")).render(<App/>);

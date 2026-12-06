"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Copy, Heart } from "lucide-react";
import { PhotoCapture } from "@/components/PhotoCapture";
import { SessionLiveUpdates } from "@/components/SessionLiveUpdates";
import { uploadPhoto } from "@/lib/client/upload";

type CreatedSession = { sessionId: string; inviteUrl: string };

export default function CreatePage() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [message, setMessage] = useState("");
  const [suggestingNote, setSuggestingNote] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [started, setStarted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedSession | null>(null);
  const [status, setStatus] = useState("WAITING_FOR_PARTNER");
  const [copied, setCopied] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [capturedPreviews, setCapturedPreviews] = useState<string[]>([]);
  const [resumeSession, setResumeSession] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setResumeSession(localStorage.getItem("oh_last_session") ?? "");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const refreshSessionStatus = useCallback(async () => {
    if (!created) return;
    try {
      const response = await fetch(`/api/sessions/${created.sessionId}/status`, { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json() as { status: string };
      setStatus(data.status);
      if (data.status === "COMPLETED") router.push(`/memory/${created.sessionId}`);
    } catch {
      setError("Connection paused. We'll keep checking when you're back online.");
    }
  }, [created, router]);

  useEffect(() => {
    if (!created) return;
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(`/api/sessions/${created.sessionId}/status`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as { status: string };
        if (!active) return;
        setStatus(data.status);
        if (data.status === "COMPLETED") router.push(`/memory/${created.sessionId}`);
      } catch {
        if (active) setError("Connection paused. We'll keep checking when you're back online.");
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [created, router, submitted]);

  async function suggestNote() {
    setSuggestingNote(true);
    setNoteError("");
    try {
      const response = await fetch("/api/ai/note", { method: "POST" });
      const result = await response.json() as { note?: string; error?: string };
      if (!response.ok || !result.note) throw new Error(result.error ?? "Could not suggest a note.");
      setMessage(result.note);
    } catch (reason) {
      setNoteError(reason instanceof Error ? reason.message : "Could not suggest a note.");
    } finally {
      setSuggestingNote(false);
    }
  }

  async function submitPhotos(images: Blob[]) {
    setBusy(true);
    setError("");
    try {
      let session = created;
      if (!session) {
        const response = await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nickname, message })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Couldn't start your photo booth.");
        session = { sessionId: data.sessionId, inviteUrl: data.inviteUrl };
        setCreated(session);
        localStorage.setItem(`oh_invite_${session.sessionId}`, session.inviteUrl);
        localStorage.setItem("oh_last_session", session.sessionId);
      }
      setCapturedPreviews(images.map((image) => URL.createObjectURL(image)));
      for (let index = 0; index < images.length; index += 1) {
        setSentCount(index);
        setUploadProgress(0);
        const form = new FormData();
        form.set("poseNumber", String(index + 1));
        form.set("photo", images[index], `frame-${index + 1}.jpg`);
        const result = await uploadPhoto(`/api/sessions/${session.sessionId}/photos`, form, setUploadProgress);
        if (!result.ok) throw new Error(result.data.error ?? `Couldn't upload frame ${index + 1}.`);
        setSentCount(index + 1);
      }
      const response = await fetch(`/api/sessions/${session.sessionId}/complete`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Couldn't submit your photos.");
      setStatus(data.status);
      setSubmitted(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the invitation. Select and copy the link instead.");
    }
  }

  return (
    <main className="page-shell create-page">
      <header className="create-header">
        <Link href="/" className="back-link"><ArrowLeft size={15} /> BACK</Link>
        <Link href="/" className="wordmark">OTHER HALF</Link>
        <span className="eyebrow">YOUR HALF / 01</span>
      </header>
      {!submitted ? (
        <>
          {!started && (
            <section className="setup-intro">
              <p className="eyebrow">LET&apos;S MAKE SOMETHING THAT LASTS</p>
              <h1 className="serif">First, a little<br /><em>hello.</em></h1>
              <p className="fine-print">Your name and a note, if you&apos;d like. Then we’ll open the booth and take four real pictures.</p>
              <form className="setup-form" onSubmit={(event) => {
                event.preventDefault();
                const cleanNickname = nickname.trim();
                if (!cleanNickname) return;
                setNickname(cleanNickname);
                setStarted(true);
              }}>
                <div className="form-field"><label htmlFor="nickname">WHAT SHOULD WE CALL YOU?</label>
                  <input id="nickname" autoComplete="nickname" maxLength={40} required value={nickname}
                    onChange={(event) => setNickname(event.target.value)} placeholder="Your name" /></div>
                <div className="form-field"><div className="message-label"><label htmlFor="message">A NOTE FOR THEM <span>(OPTIONAL)</span></label>
                  <button type="button" className="note-button" disabled={suggestingNote} onClick={() => void suggestNote()}>
                    {suggestingNote ? "THINKING…" : "SUGGEST A NOTE"}
                  </button></div>
                  <textarea id="message" maxLength={180} rows={3} value={message}
                    onChange={(event) => setMessage(event.target.value)} placeholder="Something they should know…" /></div>
                <p className="fine-print note-privacy">Only a general prompt—not your name, note, or photos—is sent to Neon AI.</p>
                {noteError && <p className="error-text" role="alert">{noteError}</p>}
                <button className="pill-button" type="submit">OPEN THE PHOTO BOOTH <ArrowUpRight size={15} /></button>
                <p className="fine-print privacy-note"><Heart size={13} /> Your photos are private, and automatically deleted after 30 days.</p>
              </form>
              {resumeSession && <Link className="resume-link" href={`/memory/${resumeSession}`}>RESUME YOUR LAST PHOTO BOOTH <ArrowUpRight size={13} /></Link>}
            </section>
          )}
          {started && (
            <div className="capture-wrap">
              <PhotoCapture title={`${nickname.toUpperCase()} / YOUR HALF`} onSubmit={submitPhotos} busy={busy} />
              {busy && <p className="upload-progress">SENDING FRAME {Math.min(sentCount + 1, 4)} OF 4 · {uploadProgress}% — KEEP THIS PAGE OPEN</p>}
              {error && <p className="error-text" role="alert">{error}</p>}
            </div>
          )}
        </>
      ) : created && (
        <section className="waiting">
          <span className="waiting-mark"><Heart size={24} /></span>
          <p className="eyebrow">YOUR HALF IS IN THE MAIL</p>
          <h1 className="serif">Now it’s their<br /><em>turn.</em></h1>
          <p className="fine-print">Share this private link with your person. Their four frames will join yours here.</p>
          <div className="creator-frames">
            {capturedPreviews.map((url, index) => <figure key={url}><Image src={url} alt={`Your pose ${index + 1}`} width={300} height={300} unoptimized /><figcaption>FRAME {index + 1}</figcaption></figure>)}
          </div>
          <div className="share-link"><span>{created.inviteUrl}</span><button className="outline-button" onClick={copyLink}><Copy size={14} /> {copied ? "COPIED" : "COPY LINK"}</button></div>
          <p className="status-line"><span /> {status === "PARTNER_IN_PROGRESS" ? "YOUR OTHER HALF IS IN THE BOOTH" : "WAITING FOR YOUR OTHER HALF"}</p>
          <SessionLiveUpdates sessionId={created.sessionId} onChange={() => { void refreshSessionStatus(); }} />
          <p className="fine-print">This private link is for one person and expires in 30 days.</p>
          {error && <p className="error-text">{error}</p>}
          <Link className="text-link" href={`/memory/${created.sessionId}`}>OPEN YOUR MEMORY ROOM <ArrowUpRight size={14} /></Link>
        </section>
      )}
      <footer className="create-footer"><span>FOUR FRAMES, TWO HEARTS</span><span>PRIVATE BY DESIGN · 30 DAY RETENTION</span></footer>
      <style jsx>{`
        .create-page{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}
        .create-header{height:76px;display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;border-bottom:1px solid rgba(23,22,21,.15)}
        .create-header .wordmark{text-align:center;text-decoration:none}.create-header .eyebrow{text-align:right;font-size:.57rem}
        .back-link{display:flex;align-items:center;gap:7px;text-decoration:none;font-size:.6rem;letter-spacing:.12em}
        .setup-intro{width:min(510px,100%);margin:65px auto 80px}
        .setup-intro h1,.waiting h1{font-size:clamp(4rem,9vw,6.8rem);line-height:.84;font-weight:400;letter-spacing:-.075em;margin:24px 0}
        .setup-intro h1 em,.waiting h1 em{font-weight:400;color:#8f4e52}
        .setup-intro>.fine-print{max-width:380px;margin:0 0 33px}
        .setup-form{max-width:410px}.form-field label span{color:#887b79;font-size:.6rem}
        .message-label{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .note-button{min-height:44px;border:0;background:transparent;color:#8f4e52;font-size:.55rem;letter-spacing:.08em;padding:8px 0;white-space:nowrap}
        .note-button:disabled{opacity:.55}.note-privacy{margin-top:-9px;font-size:.64rem}
        .privacy-note{display:flex;gap:7px;align-items:center;margin-top:16px}
        .resume-link{display:inline-flex;align-items:center;gap:7px;margin-top:18px;font-size:.62rem;letter-spacing:.1em;text-decoration:none}
        .capture-wrap{padding:42px 0 60px}
        .waiting{width:min(560px,100%);margin:90px auto;text-align:center}
        .waiting-mark{width:56px;height:56px;border:1px solid rgba(23,22,21,.25);border-radius:50%;display:grid;place-items:center;margin:0 auto 24px;color:#8f4e52}
        .waiting h1{font-size:clamp(4rem,8vw,6rem)}
        .waiting>.fine-print{max-width:410px;margin:0 auto 22px}
        .creator-frames{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:24px 0}
        .creator-frames figure{margin:0;padding:5px 5px 8px;background:var(--paper);box-shadow:0 6px 15px rgba(49,31,30,.1)}
        .creator-frames img{display:block;width:100%;aspect-ratio:1;object-fit:cover;filter:grayscale(1)}
        .creator-frames figcaption{font-size:.48rem;letter-spacing:.1em;margin-top:6px}
        .share-link{display:flex;gap:9px;align-items:center;justify-content:space-between;padding:8px 8px 8px 14px;background:rgba(255,250,243,.58);border:1px solid rgba(23,22,21,.14);border-radius:6px;margin:30px 0 18px}
        .share-link span{font-size:.76rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .share-link .outline-button{display:flex;align-items:center;gap:8px;white-space:nowrap}
        .status-line{display:flex;justify-content:center;align-items:center;gap:9px;font-size:.63rem;letter-spacing:.14em;margin:24px 0 12px}
        .status-line span{width:7px;height:7px;border-radius:50%;background:#9e565a;box-shadow:0 0 0 4px rgba(158,86,90,.12);animation:pulse 1.8s infinite}
        .text-link{display:inline-flex;align-items:center;gap:7px;margin-top:23px;font-size:.65rem;letter-spacing:.1em;text-decoration:none}
        .upload-progress{text-align:center;font-size:.65rem;letter-spacing:.1em;margin-top:15px}
        .create-footer{margin-top:auto;display:flex;justify-content:space-between;border-top:1px solid rgba(23,22,21,.15);padding:20px 0;font-size:.54rem;letter-spacing:.12em}
        @keyframes pulse{50%{box-shadow:0 0 0 7px rgba(158,86,90,0)}}
        @media(max-width:600px){.create-header{height:66px;grid-template-columns:1fr auto 1fr;gap:6px}.create-header .eyebrow{font-size:.49rem;white-space:nowrap}.back-link{font-size:.55rem}.setup-intro{margin:38px auto 48px}.waiting{margin:42px auto}.share-link{align-items:stretch;flex-direction:column}.share-link .outline-button{justify-content:center}.create-footer{gap:8px;flex-direction:column;padding-bottom:max(18px,env(safe-area-inset-bottom))}.creator-frames{gap:5px}}
      `}</style>
    </main>
  );
}

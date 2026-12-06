"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Copy, Heart, Trash2 } from "lucide-react";
import { Photostrip } from "@/components/Photostrip";
import { PhotoCapture } from "@/components/PhotoCapture";
import { SessionLiveUpdates } from "@/components/SessionLiveUpdates";
import { uploadPhoto } from "@/lib/client/upload";
import type { PhotostripSettings } from "@/lib/photostrip/settings";

type Person = { id: string; role: "creator" | "partner"; nickname: string; completedAt: string | null; photoCount: number };
type SessionData = {
  id: string;
  status: string;
  message: string | null;
  expiresAt: string;
  completedAt: string | null;
  role: "creator" | "partner";
  participants: Person[];
  photos: Array<{ id: string; poseNumber: number; participantId: string }>;
  photostripId: string | null;
  photostripSettings: PhotostripSettings;
};

export default function MemoryPage() {
  const { token } = useParams<{ token: string }>();
  const sessionId = token;
  const router = useRouter();
  const [data, setData] = useState<SessionData | null>(null);
  const [inviteUrl, setInviteUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [resuming, setResuming] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/sessions/${sessionId}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "This private memory couldn't be opened.");
    setData(result);
    return result as SessionData;
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      load().then((result) => {
        if (active && result.role === "creator" && result.status === "WAITING_FOR_PARTNER") {
          const saved = localStorage.getItem(`oh_invite_${sessionId}`);
          if (saved) setInviteUrl(saved);
        }
      }).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load your memory.");
      }).finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [load, sessionId]);

  const sessionStatus = data?.status;
  useEffect(() => {
    if (!sessionStatus || ["COMPLETED", "EXPIRED", "CANCELLED"].includes(sessionStatus)) return;
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const result = await load();
        if (result.status === "COMPLETED") setError("");
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Connection paused. Reconnecting…");
      }
    };
    const timer = window.setInterval(() => { void poll(); }, 5000);
    const onVisible = () => { if (document.visibilityState === "visible") void poll(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [sessionStatus, load]);

  async function createInvite() {
    setError("");
    try {
      const response = await fetch(`/api/sessions/${sessionId}/invite`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Couldn't create a new invitation.");
      setInviteUrl(result.inviteUrl);
      localStorage.setItem(`oh_invite_${sessionId}`, result.inviteUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't create a new invitation.");
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the invitation. Select and copy the link instead.");
    }
  }

  async function revokeInvite() {
    try {
      const response = await fetch(`/api/sessions/${sessionId}/invite/revoke`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Could not revoke this invitation.");
        return;
      }
      localStorage.removeItem(`oh_invite_${sessionId}`);
      setInviteUrl("");
    } catch {
      setError("Could not reach the server to revoke this invitation.");
    }
  }

  async function deleteMemory() {
    if (!window.confirm("Delete this private memory and all its photos for both people? This cannot be undone.")) return;
    try {
      const response = await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Could not delete this memory. Please try again.");
        return;
      }
      localStorage.removeItem(`oh_invite_${sessionId}`);
      localStorage.removeItem("oh_last_session");
      router.push("/");
    } catch {
      setError("Could not reach the server to delete this memory. Please retry.");
    }
  }

  async function resumeCreator(photos: Blob[]) {
    setResuming(true);
    setError("");
    try {
      for (let index = 0; index < photos.length; index += 1) {
        const form = new FormData();
        form.set("poseNumber", String(index + 1));
        form.set("photo", photos[index], `frame-${index + 1}.jpg`);
        const result = await uploadPhoto(`/api/sessions/${sessionId}/photos`, form, () => {});
        if (!result.ok) throw new Error(result.data.error ?? `Could not upload frame ${index + 1}.`);
      }
      const response = await fetch(`/api/sessions/${sessionId}/complete`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not submit your photos.");
      const updated = await load();
      setData(updated);
      if (updated.status === "WAITING_FOR_PARTNER") setInviteUrl("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The photo booth could not be resumed.");
    } finally {
      setResuming(false);
    }
  }
  const creator = data?.participants.find((person) => person.role === "creator");
  const partner = data?.participants.find((person) => person.role === "partner");
  const creatorPhotos = data?.photos.filter((photo) => photo.participantId === creator?.id) ?? [];
  return (
    <main className="page-shell memory-page">
      <header className="memory-header">
        <Link href="/" className="back-link"><ArrowLeft size={15} /> OTHER HALF</Link>
        <span className="eyebrow">YOUR PRIVATE MEMORY</span>
        {data && <button className="delete-button" onClick={() => void deleteMemory()} aria-label="Delete this memory"><Trash2 size={15} /></button>}
      </header>
      {loading ? <p className="loading serif">Finding your little memory…</p> : error && !data ? (
        <section className="empty-state"><Heart size={25} /><h1 className="serif">This memory is<br />just out of reach.</h1><p>{error}</p><Link className="pill-button" href="/">BACK HOME</Link></section>
      ) : data ? (
        <>
          <section className="memory-intro">
            <p className="eyebrow">{data.status === "COMPLETED" ? "A MEMORY, MADE TOGETHER" : "THE PHOTO BOOTH IS OPEN"}</p>
            <h1 className="serif">{data.status === "COMPLETED" ? <>Look what<br /><em>you made.</em></> : <>A little bit<br /><em>closer.</em></>}</h1>
            <p className="fine-print">A private photo strip for {creator?.nickname}{partner ? ` and ${partner.nickname}` : " and your other half"}.</p>
          </section>
          {data.status === "CREATED" && data.role === "creator" ? (
            <section className="resume-capture">
              <p className="eyebrow">YOUR CAMERA SESSION PAUSED</p>
              <h2 className="serif">Pick up where<br /><em>you left off.</em></h2>
              <p className="fine-print">Retake the four frames and submit them when you&apos;re ready.</p>
              <PhotoCapture title={`${creator?.nickname.toUpperCase() ?? "YOUR HALF"} / RESUME`}
                onSubmit={resumeCreator} busy={resuming} />
            </section>
          ) : data.status !== "COMPLETED" ? (
            <section className="waiting-room">
              <div className="creator-frames">
                {creatorPhotos.map((photo) => <figure key={photo.id}><Image src={`/api/media/${photo.id}`} alt={`${creator?.nickname}'s pose ${photo.poseNumber}`} width={600} height={450} unoptimized /><figcaption>FRAME {photo.poseNumber}</figcaption></figure>)}
              </div>
              <div className="waiting-copy">
                <span className="waiting-heart"><Heart size={20} /></span>
                <h2 className="serif">{partner ? `${partner.nickname} is here.` : "Your half is ready."}</h2>
                <p className="fine-print">{partner ? `${partner.nickname} is taking their four photos now. We’ll bring your frames together as soon as they’re done.` : "Send your private invitation to the person who belongs in the other half."}</p>
                {data.role === "creator" && (
                  inviteUrl ? (
                    <div className="invite-line"><span>{inviteUrl}</span><button className="outline-button" onClick={() => void copyInvite()}><Copy size={14} /> {copied ? "COPIED" : "COPY"}</button>
                      <button className="revoke-button" onClick={() => void revokeInvite()}>REVOKE</button></div>
                  ) : <button className="pill-button" onClick={() => void createInvite()}>MAKE AN INVITATION LINK <ArrowUpRight size={14} /></button>
                )}
                <p className="status-line"><span /> {partner ? `IN THE BOOTH · ${partner.photoCount} OF 4 FRAMES` : "WAITING FOR YOUR PERSON"}</p>
                <SessionLiveUpdates sessionId={sessionId} onChange={() => { void load(); }} />
                <p className="fine-print">Private for 30 days, then gently deleted.</p>
              </div>
            </section>
          ) : (
            <Photostrip sessionId={sessionId} photos={data.photos} participants={data.participants}
                message={data.message} completedAt={data.completedAt} initialSettings={data.photostripSettings} />
          )}
          {error && <p className="error-text" role="alert">{error}</p>}
          <div className="memory-end"><Link href="/create" className="outline-button">MAKE ANOTHER LITTLE MEMORY <ArrowUpRight size={14} /></Link></div>
        </>
      ) : null}
      <footer className="memory-footer"><span>YOUR PHOTOS ARE PRIVATE</span><span>DELETED AFTER 30 DAYS</span></footer>
      <style jsx>{`
        .memory-page{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}
        .memory-header{height:76px;display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;border-bottom:1px solid rgba(23,22,21,.14)}
        .memory-header .eyebrow{text-align:center;font-size:.57rem}.back-link{display:flex;align-items:center;gap:7px;text-decoration:none;font-size:.62rem;letter-spacing:.1em}
        .delete-button{justify-self:end;width:44px;height:44px;border:1px solid rgba(23,22,21,.22);border-radius:50%;display:grid;place-items:center;background:transparent}
        .delete-button:hover{background:rgba(255,250,243,.65)}
        .memory-intro{padding:62px 0 34px}.memory-intro h1,.empty-state h1{font-size:clamp(4rem,9vw,6.6rem);line-height:.85;letter-spacing:-.075em;font-weight:400;margin:19px 0}
        .memory-intro h1 em,.empty-state h1 em{font-weight:400;color:#8f4e52}
        .memory-intro .fine-print{margin:0}
        .resume-capture{padding:10px 0 48px}.resume-capture h2{font-size:clamp(2.4rem,5vw,4rem);font-weight:400;line-height:.9;letter-spacing:-.06em;margin:15px 0}.resume-capture h2 em{color:#8f4e52;font-weight:400}.resume-capture>.fine-print{margin-bottom:28px}
        .waiting-room{display:grid;grid-template-columns:1fr .8fr;gap:50px;align-items:center;padding:15px 0 50px}
        .creator-frames{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}
        .creator-frames figure{margin:0;padding:7px 7px 10px;background:var(--paper);box-shadow:0 8px 20px rgba(49,31,30,.1);transform:rotate(var(--tilt, -1deg))}
        .creator-frames figure:nth-child(even){--tilt:1deg}
        .creator-frames img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;filter:grayscale(1)}
        .creator-frames figcaption{text-align:center;font-size:.53rem;letter-spacing:.15em;padding-top:8px}
        .waiting-heart{display:grid;place-items:center;width:44px;height:44px;border:1px solid rgba(23,22,21,.18);border-radius:50%;color:#8f4e52}
        .waiting-copy h2{font-size:clamp(2rem,4vw,3rem);line-height:.95;font-weight:400;letter-spacing:-.05em;margin:19px 0}
        .waiting-copy>.fine-print{max-width:330px}
        .invite-line{display:flex;gap:7px;align-items:center;padding:7px 7px 7px 12px;background:rgba(255,250,243,.6);margin:23px 0 15px}
        .invite-line span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.69rem}
        .invite-line .outline-button{display:flex;align-items:center;gap:7px}
        .revoke-button{border:0;background:transparent;color:#8f4e52;font-size:.57rem;letter-spacing:.08em;padding:8px}
        .status-line{display:flex;align-items:center;gap:9px;font-size:.6rem;letter-spacing:.11em;margin:26px 0 10px}
        .status-line span{width:7px;height:7px;background:#a65a5d;border-radius:50%;animation:pulse 1.8s infinite}
        .loading{margin:95px auto;font-size:1.9rem}
        .empty-state{margin:100px auto;text-align:center;max-width:440px}.empty-state h1{font-size:4rem}.empty-state p{color:var(--muted);margin-bottom:24px}
        .memory-end{padding:20px 0 35px;text-align:center}.memory-end .outline-button{display:inline-flex;align-items:center;gap:8px}
        .memory-footer{margin-top:auto;display:flex;justify-content:space-between;border-top:1px solid rgba(23,22,21,.14);padding:18px 0;font-size:.54rem;letter-spacing:.13em}
        @keyframes pulse{50%{box-shadow:0 0 0 6px rgba(166,90,93,0)}}
        @media(max-width:740px){.waiting-room{grid-template-columns:1fr;gap:32px}.creator-frames{max-width:500px}.waiting-copy{max-width:500px}}
        @media(max-width:500px){.memory-header{height:65px;grid-template-columns:1fr auto 1fr;gap:6px}.memory-header .eyebrow{font-size:.48rem;white-space:nowrap}.back-link{font-size:.55rem}.memory-intro{padding-top:35px}.creator-frames{gap:9px}.creator-frames figure{padding:5px 5px 8px}.invite-line{flex-wrap:wrap}.invite-line span{flex:1 0 100%;min-width:0;padding:5px 0}.invite-line .outline-button{flex:1}.revoke-button{min-height:44px}.memory-footer{font-size:.48rem;gap:8px;flex-wrap:wrap;padding-bottom:max(18px,env(safe-area-inset-bottom))}}
      `}</style>
    </main>
  );
}

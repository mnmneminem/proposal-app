"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowRight, Heart } from "lucide-react";
import { PhotoCapture } from "@/components/PhotoCapture";
import { uploadPhoto } from "@/lib/client/upload";

type Invite = { available: boolean; joined?: boolean; sessionId?: string; nickname?: string; creator?: string; message?: string | null; photos?: Array<{ id: string; poseNumber: number }> };

export default function PartnerPage() {
  const router = useRouter();
  const { token } = useParams<{ token: string }>();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [nickname, setNickname] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentCount, setSentCount] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    let active = true;
    fetch(`/api/invitations/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "This invitation is no longer available.");
        if (active) {
          setInvite(data);
          if (data.joined) setNickname(data.nickname ?? "");
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Couldn't open this invitation.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  async function join(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/invitations/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, nickname })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Couldn't join this photo booth.");
      setInvite({
        available: false,
        joined: true,
        sessionId: data.sessionId,
        creator: data.creator,
        message: data.message,
        photos: data.photos
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't join this photo booth.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPhotos(images: Blob[]) {
    if (!invite?.sessionId) return;
    setBusy(true);
    setError("");
    try {
      for (let index = 0; index < images.length; index += 1) {
        setSentCount(index);
        setUploadProgress(0);
        const form = new FormData();
        form.set("poseNumber", String(index + 1));
        form.set("photo", images[index], `frame-${index + 1}.jpg`);
        const result = await uploadPhoto(`/api/sessions/${invite.sessionId}/photos`, form, setUploadProgress);
        if (!result.ok) throw new Error(result.data.error ?? `Couldn't upload frame ${index + 1}.`);
        setSentCount(index + 1);
      }
      const response = await fetch(`/api/sessions/${invite.sessionId}/complete`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Couldn't submit your photos.");
      router.push(`/memory/${invite.sessionId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-shell invite-page">
      <header className="invite-header"><span className="wordmark">OTHER HALF</span><span className="eyebrow">A PRIVATE INVITATION</span></header>
      {loading ? <p className="loading serif">One little moment…</p> : invite?.joined ? (
        <div className="partner-booth">
          <div className="partner-heading">
            <p className="eyebrow">YOUR OTHER HALF IS {invite.creator?.toUpperCase()}</p>
            <h1 className="serif">They saved a<br /><em>place for you.</em></h1>
            {invite.message && <blockquote className="message-note serif">“{invite.message}”</blockquote>}
            <p className="fine-print">Take the same four poses, and your matching memory will be ready.</p>
          </div>
          <PhotoCapture title={`${nickname.toUpperCase() || "YOUR HALF"} / YOUR FOUR FRAMES`}
            partnerPhotos={invite.photos} referenceName={invite.creator} onSubmit={submitPhotos} busy={busy} />
          {busy && <p className="upload-progress">SENDING FRAME {Math.min(sentCount + 1, 4)} OF 4 · {uploadProgress}% — KEEP THIS PAGE OPEN</p>}
          {error && <p className="error-text" role="alert">{error}</p>}
        </div>
      ) : invite?.available ? (
        <section className="join-card">
          <span className="heart-mark"><Heart size={21} /></span>
          <p className="eyebrow">A LITTLE NOTE FROM {invite.creator?.toUpperCase()}</p>
          <h1 className="serif">Your other half<br />is <em>waiting.</em></h1>
          {invite.message && <blockquote className="message-note serif">“{invite.message}”</blockquote>}
          <p className="fine-print">They took four pictures just for you. Add your half to the photo strip.</p>
          <form onSubmit={join}>
            <div className="form-field"><label htmlFor="partner-name">WHAT SHOULD WE CALL YOU?</label>
              <input id="partner-name" autoComplete="nickname" maxLength={40} required value={nickname}
                onChange={(event) => setNickname(event.target.value)} placeholder="Your name" /></div>
            <button className="pill-button" disabled={busy}>JOIN THEIR PHOTO BOOTH <ArrowRight size={15} /></button>
          </form>
          <p className="fine-print retention">Your photos are private, and this memory is kept for 30 days.</p>
          {error && <p className="error-text" role="alert">{error}</p>}
        </section>
      ) : <section className="join-card"><span className="heart-mark"><Heart size={21} /></span>
        <h1 className="serif">This little<br /><em>link is gone.</em></h1><p className="fine-print">{error || "The invitation has already been used or has expired."}</p>
      </section>}
      <footer className="invite-footer"><span>PRIVATE BY DESIGN</span><span>THE OTHER HALF</span></footer>
      <style jsx>{`
        .invite-page{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}
        .invite-header{height:76px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(23,22,21,.14)}
        .invite-header .eyebrow{font-size:.58rem}.join-card{width:min(480px,100%);margin:65px auto 80px}
        .heart-mark{width:48px;height:48px;border:1px solid rgba(23,22,21,.22);border-radius:50%;display:grid;place-items:center;color:#8f4e52;margin-bottom:26px}
        .join-card h1,.partner-heading h1{font-size:clamp(3.8rem,8vw,5.8rem);line-height:.86;letter-spacing:-.07em;font-weight:400;margin:20px 0}
        .join-card h1 em,.partner-heading h1 em{color:#8f4e52;font-weight:400}
        .join-card>.fine-print{max-width:370px;margin:0 0 25px}
        .join-card form{max-width:390px}.message-note{border-left:1px solid #aa5a5e;padding:5px 0 5px 17px;color:#664447;font-size:1.15rem;line-height:1.5;margin:22px 0}
        .join-card .retention{margin-top:17px;font-size:.7rem}
        .partner-booth{padding:42px 0 60px}.partner-heading{max-width:570px;margin-bottom:40px}
        .partner-heading h1{font-size:clamp(3.5rem,7vw,5rem);margin:18px 0}
        .partner-heading .fine-print{max-width:400px}
        .loading{margin:100px auto;font-size:2rem}
        .upload-progress{text-align:center;font-size:.65rem;letter-spacing:.1em;margin-top:15px}
        .invite-footer{margin-top:auto;display:flex;justify-content:space-between;padding:18px 0;border-top:1px solid rgba(23,22,21,.14);font-size:.55rem;letter-spacing:.13em}
        @media(max-width:600px){.invite-header{height:65px}.join-card{margin:40px auto}.partner-booth{padding-top:22px}.partner-heading{margin-bottom:24px}.invite-footer{font-size:.5rem;padding-bottom:max(18px,env(safe-area-inset-bottom))}}
      `}</style>
    </main>
  );
}

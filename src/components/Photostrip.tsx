"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Download, Share2, Sparkles } from "lucide-react";
import { renderPhotostrip, type StripColorMode, type StripPhoto, type StripPhotoCache, type StripPerson, type StripPreset } from "@/lib/photostrip/render";

type Props = {
  sessionId: string;
  photos: StripPhoto[];
  participants: StripPerson[];
  message: string | null;
  completedAt: string | null;
};

const presets: Array<{ value: StripPreset; label: string; note: string }> = [
  { value: "classic", label: "Classic", note: "soft silver, clean grain" },
  { value: "romantic", label: "Romantic", note: "warm paper, tender tone" },
  { value: "analog", label: "Analog", note: "deep contrast, film texture" }
];

async function saveBackup(sessionId: string, blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Your browser could not prepare the private backup.");
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const backup = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("The backup image could not be compressed.")), "image/jpeg", 0.84);
  });
  const form = new FormData();
  form.set("photostrip", backup, "other-half.jpg");
  const response = await fetch(`/api/sessions/${sessionId}/photostrip`, { method: "POST", body: form });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Couldn't save the photo strip.");
}

export function Photostrip({ sessionId, photos, participants, message, completedAt }: Props) {
  const [preset, setPreset] = useState<StripPreset>("classic");
  const [colorMode, setColorMode] = useState<StripColorMode>("monochrome");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const photoCache = useRef<StripPhotoCache>(new Map());
  const previewUrl = useRef("");

  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);

  useEffect(() => {
    let active = true;
    let saveTimer: number | undefined;
    async function generate() {
      setBusy(true);
      setError("");
      try {
        const blob = await renderPhotostrip({
          photos,
          participants,
          message,
          date: completedAt ? new Date(completedAt) : new Date(),
          preset,
          colorMode,
          photoCache: photoCache.current
        });
        if (!active) return;
        const nextPreview = URL.createObjectURL(blob);
        const previousPreview = previewUrl.current;
        previewUrl.current = nextPreview;
        setPreview(nextPreview);
        setBusy(false);
        if (previousPreview) window.setTimeout(() => URL.revokeObjectURL(previousPreview), 1000);
        saveTimer = window.setTimeout(() => {
          void saveBackup(sessionId, blob).catch((reason: unknown) => {
            if (active) setError(reason instanceof Error ? reason.message : "The private backup couldn't be saved.");
          });
        }, 500);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "The photo strip couldn't be made.");
      } finally {
        if (active) setBusy(false);
      }
    }
    void generate();
    return () => {
      active = false;
      if (saveTimer !== undefined) window.clearTimeout(saveTimer);
    };
  }, [colorMode, completedAt, message, participants, photos, preset, sessionId]);

  async function share() {
    if (!preview) return;
    try {
      const response = await fetch(preview);
      if (!response.ok) throw new Error("The generated photostrip is no longer available.");
      const file = new File([await response.blob()], "other-half.png", { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: "Our Other Half photostrip", files: [file] });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setError("Sharing isn't supported here, so your private memory link was copied instead.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The photostrip couldn't be shared.");
    }
  }

  return (
    <section className="strip-section">
      <div className="strip-heading">
        <p className="eyebrow"><Sparkles size={13} /> YOUR LITTLE KEEPSAKE</p>
        <h2 className="serif">Two halves.<br /><em>One little memory.</em></h2>
        <p className="fine-print">Made from all eight real photos, just for the two of you.</p>
      </div>
      <div className="preset-row" role="group" aria-label="Photostrip style">
        {presets.map((option) => (
          <button key={option.value} className={`preset ${preset === option.value ? "chosen" : ""}`}
            onClick={() => setPreset(option.value)}>
            <strong>{option.label}</strong><span>{option.note}</span>
          </button>
        ))}
      </div>
      <div className="mode-row" role="group" aria-label="Photostrip color mode">
        <span>PHOTO TREATMENT</span>
        <button type="button" aria-pressed={colorMode === "monochrome"} className={colorMode === "monochrome" ? "mode-chosen" : ""}
          onClick={() => setColorMode("monochrome")}>BLACK &amp; WHITE</button>
        <button type="button" aria-pressed={colorMode === "color"} className={colorMode === "color" ? "mode-chosen" : ""}
          onClick={() => setColorMode("color")}>COLOR</button>
      </div>
      {preview && <Image className="strip-preview" src={preview} alt="Your completed Other Half photostrip" width={1320} height={1950} unoptimized />}
      {busy && <p className="status-note">MAKING YOUR PHOTO STRIP…</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="strip-actions">
        <a className="pill-button" href={preview || undefined} download="other-half.png" aria-disabled={!preview || busy}>
          <Download size={15} /> DOWNLOAD PNG
        </a>
        <button className="outline-button" disabled={!preview || busy} onClick={() => void share()}><Share2 size={15} /> SHARE MEMORY</button>
      </div>
      <style jsx>{`
        .strip-section{display:grid;grid-template-columns:1fr 1fr;gap:20px 55px;align-items:start;padding:52px 0}
        .strip-heading{grid-column:1/-1}.strip-heading .eyebrow{display:flex;align-items:center;gap:8px}
        .strip-heading h2{font-size:clamp(3rem,6vw,4.7rem);line-height:.9;letter-spacing:-.065em;font-weight:400;margin:17px 0}
        .strip-heading h2 em{color:#8f4e52;font-weight:400}.strip-heading .fine-print{margin:0}
        .preset-row{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
        .preset{min-width:0;min-height:70px;text-align:left;background:rgba(255,250,243,.4);border:1px solid rgba(23,22,21,.18);border-radius:4px;padding:12px}
        .preset.chosen{border-color:var(--ink);background:rgba(255,250,243,.8)}
        .preset strong,.preset span{display:block}.preset strong{font:italic 1.1rem Georgia}.preset span{font-size:.63rem;color:var(--muted);margin-top:5px}
        .mode-row{grid-column:1/-1;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
        .mode-row span{margin-right:4px;font-size:.57rem;letter-spacing:.13em;color:var(--muted)}
        .mode-row button{min-height:44px;padding:0 12px;border:1px solid rgba(23,22,21,.2);border-radius:18px;background:transparent;font-size:.58rem;letter-spacing:.07em}
        .mode-row button.mode-chosen{border-color:var(--ink);background:var(--ink);color:var(--paper)}
        .strip-preview{grid-column:1;grid-row:3/5;width:min(100%,520px);border:8px solid var(--paper);box-shadow:0 12px 35px rgba(49,31,30,.14)}
        .status-note{grid-column:2;align-self:end;font-size:.62rem;letter-spacing:.13em}
        .error-text{grid-column:2}
        .strip-actions{grid-column:2;display:flex;flex-wrap:wrap;gap:10px;align-self:start}
        .strip-actions .outline-button{display:flex;gap:8px;align-items:center}
        .strip-actions .pill-button[aria-disabled=true]{opacity:.5;pointer-events:none}
        @media(max-width:700px){.strip-section{grid-template-columns:minmax(0,1fr);gap:16px;padding:30px 0}.strip-heading,.preset-row,.mode-row,.strip-preview,.status-note,.error-text,.strip-actions{grid-column:1;grid-row:auto}.strip-preview{width:min(100%,440px);justify-self:center}.strip-actions{justify-content:center}}
        @media(max-width:440px){.preset-row{gap:5px}.preset{padding:9px 7px}.preset span{font-size:.62rem}.strip-actions{flex-direction:column}.strip-actions>*{width:100%;justify-content:center}}
      `}</style>
    </section>
  );
}

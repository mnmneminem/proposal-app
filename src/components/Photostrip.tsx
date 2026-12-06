"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowLeftRight, ArrowUp, Download, Share2, Sparkles } from "lucide-react";
import { getStripDimensions, renderPhotostrip, type StripPhoto, type StripPhotoCache, type StripPerson, type StripPreset } from "@/lib/photostrip/render";
import type { PhotostripSettings } from "@/lib/photostrip/settings";

type Props = {
  sessionId: string;
  photos: StripPhoto[];
  participants: StripPerson[];
  message: string | null;
  completedAt: string | null;
  initialSettings: PhotostripSettings;
};

const presets: Array<{ value: StripPreset; label: string; note: string }> = [
  { value: "classic", label: "Classic", note: "soft silver, clean grain" },
  { value: "romantic", label: "Romantic", note: "warm paper, tender tone" },
  { value: "analog", label: "Analog", note: "deep contrast, film texture" }
];

async function saveBackup(sessionId: string, blob: Blob, settings: PhotostripSettings) {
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
  form.set("settings", JSON.stringify(settings));
  const response = await fetch(`/api/sessions/${sessionId}/photostrip`, { method: "POST", body: form });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Couldn't save the photo strip.");
}

export function Photostrip({ sessionId, photos, participants, message, completedAt, initialSettings }: Props) {
  const [settings, setSettings] = useState<PhotostripSettings>(initialSettings);
  const serverSettingsKey = JSON.stringify(initialSettings);
  const lastServerSettingsKey = useRef(serverSettingsKey);
  const [preview, setPreview] = useState("");
  const [previewLayout, setPreviewLayout] = useState<PhotostripSettings["layout"]>("portrait");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const photoCache = useRef<StripPhotoCache>(new Map());
  const previewUrl = useRef("");

  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);

  useEffect(() => {
    if (serverSettingsKey === lastServerSettingsKey.current) return;
    lastServerSettingsKey.current = serverSettingsKey;
    setSettings(initialSettings);
  }, [initialSettings, serverSettingsKey]);

  function movePose(index: number, offset: -1 | 1) {
    setSettings((current) => {
      const target = index + offset;
      if (target < 0 || target >= current.poseOrder.length) return current;
      const poseOrder = [...current.poseOrder];
      [poseOrder[index], poseOrder[target]] = [poseOrder[target], poseOrder[index]];
      return { ...current, poseOrder };
    });
  }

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
          preset: settings.preset,
          colorMode: settings.colorMode,
          layout: settings.layout,
          poseOrder: settings.poseOrder,
          swapPositions: settings.swapPositions,
          photoCache: photoCache.current
        });
        if (!active) return;
        const nextPreview = URL.createObjectURL(blob);
        const previousPreview = previewUrl.current;
        previewUrl.current = nextPreview;
        setPreview(nextPreview);
        setPreviewLayout(settings.layout);
        setBusy(false);
        if (previousPreview) window.setTimeout(() => URL.revokeObjectURL(previousPreview), 1000);
        saveTimer = window.setTimeout(() => {
          void saveBackup(sessionId, blob, settings).catch((reason: unknown) => {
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
  }, [completedAt, message, participants, photos, sessionId, settings]);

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

  const stripDimensions = getStripDimensions(previewLayout);

  return (
    <section className="strip-section">
      <div className="strip-heading">
        <p className="eyebrow"><Sparkles size={13} /> YOUR LITTLE KEEPSAKE</p>
        <h2 className="serif">Two halves.<br /><em>One little memory.</em></h2>
        <p className="fine-print">Made from all eight real photos, just for the two of you.</p>
      </div>
      <div className="preset-row" role="group" aria-label="Photostrip style">
        {presets.map((option) => (
          <button key={option.value} className={`preset ${settings.preset === option.value ? "chosen" : ""}`}
              onClick={() => setSettings((current) => ({ ...current, preset: option.value }))}>
            <strong>{option.label}</strong><span>{option.note}</span>
          </button>
        ))}
      </div>
      <div className="mode-row" role="group" aria-label="Photostrip color mode">
        <span>PHOTO TREATMENT</span>
        <button type="button" aria-pressed={settings.colorMode === "monochrome"} className={settings.colorMode === "monochrome" ? "mode-chosen" : ""}
          onClick={() => setSettings((current) => ({ ...current, colorMode: "monochrome" }))}>BLACK &amp; WHITE</button>
        <button type="button" aria-pressed={settings.colorMode === "color"} className={settings.colorMode === "color" ? "mode-chosen" : ""}
          onClick={() => setSettings((current) => ({ ...current, colorMode: "color" }))}>COLOR</button>
      </div>
      <div className="layout-row" role="group" aria-label="Photostrip output shape">
        <span>OUTPUT SHAPE</span>
        <button type="button" aria-pressed={settings.layout === "portrait"} className={settings.layout === "portrait" ? "layout-chosen" : ""}
          onClick={() => setSettings((current) => ({ ...current, layout: "portrait" }))}>PORTRAIT</button>
        <button type="button" aria-pressed={settings.layout === "square"} className={settings.layout === "square" ? "layout-chosen" : ""}
          onClick={() => setSettings((current) => ({ ...current, layout: "square" }))}>SQUARE</button>
        <button type="button" className={`swap-button ${settings.swapPositions ? "layout-chosen" : ""}`} aria-pressed={settings.swapPositions} onClick={() => setSettings((current) => ({ ...current, swapPositions: !current.swapPositions }))}>
          <ArrowLeftRight size={14} /> {settings.swapPositions ? "RESTORE POSITIONS" : settings.layout === "portrait" ? "SWAP LEFT / RIGHT" : "SWAP TOP / BOTTOM"}
        </button>
      </div>
      <div className="pose-order" role="group" aria-label="Reorder matching pose pairs">
        <span>POSE ORDER</span>
        {settings.poseOrder.map((pose, index) => (
          <div className="pose-order-item" key={pose}>
            <strong>POSE {pose}</strong>
            <button type="button" aria-label={`Move pose ${pose} earlier`} disabled={index === 0} onClick={() => movePose(index, -1)}>
              <ArrowUp size={14} />
            </button>
            <button type="button" aria-label={`Move pose ${pose} later`} disabled={index === settings.poseOrder.length - 1} onClick={() => movePose(index, 1)}>
              <ArrowDown size={14} />
            </button>
          </div>
        ))}
      </div>
      {preview && <Image className="strip-preview" src={preview} alt="Your completed Other Half photostrip"
        width={stripDimensions.width} height={stripDimensions.height} unoptimized />}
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
        .layout-row{grid-column:1/-1;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
        .layout-row>span,.pose-order>span{margin-right:4px;font-size:.57rem;letter-spacing:.13em;color:var(--muted)}
        .layout-row button{min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;border:1px solid rgba(23,22,21,.2);border-radius:18px;background:transparent;font-size:.58rem;letter-spacing:.07em}
        .layout-row button.layout-chosen{border-color:var(--ink);background:var(--ink);color:var(--paper)}
        .pose-order{grid-column:1/-1;display:flex;align-items:center;gap:7px;flex-wrap:wrap}
        .pose-order-item{display:flex;align-items:center;gap:3px;padding:3px 4px 3px 9px;border:1px solid rgba(23,22,21,.16);border-radius:22px}
        .pose-order-item strong{font-size:.52rem;letter-spacing:.04em}
        .pose-order-item button{width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent}
        .pose-order-item button:disabled{opacity:.35;cursor:default}
        .strip-preview{grid-column:1;grid-row:auto;align-self:start;width:min(100%,520px);height:auto;border:8px solid var(--paper);box-shadow:0 12px 35px rgba(49,31,30,.14)}
        .status-note{grid-column:2;align-self:end;font-size:.62rem;letter-spacing:.13em}
        .error-text{grid-column:2}
        .strip-actions{grid-column:2;display:flex;flex-wrap:wrap;gap:10px;align-self:start}
        .strip-actions .outline-button{display:flex;gap:8px;align-items:center}
        .strip-actions .pill-button[aria-disabled=true]{opacity:.5;pointer-events:none}
        @media(max-width:700px){.strip-section{grid-template-columns:minmax(0,1fr);gap:16px;padding:30px 0}.strip-heading,.preset-row,.mode-row,.layout-row,.pose-order,.strip-preview,.status-note,.error-text,.strip-actions{grid-column:1;grid-row:auto}.strip-preview{width:min(100%,440px);justify-self:center}.strip-actions{justify-content:center}}
        @media(max-width:440px){.preset-row{gap:5px}.preset{padding:9px 7px}.preset span{font-size:.62rem}.mode-row,.layout-row{gap:6px}.layout-row>span{flex-basis:100%}.pose-order{gap:4px}.pose-order-item{gap:1px;padding-left:6px}.pose-order-item strong{font-size:.48rem}.pose-order-item button{width:40px;height:40px}.strip-actions{flex-direction:column}.strip-actions>*{width:100%;justify-content:center}}
      `}</style>
    </section>
  );
}

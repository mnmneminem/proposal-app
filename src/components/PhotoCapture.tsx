"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Camera, Check, ChevronRight, Eye, EyeOff, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { useCamera } from "@/hooks/useCamera";

const poses = [
  "Give your best smile.",
  "Look at your other half.",
  "Blow a kiss.",
  "Show them how much you miss them."
];

type Props = {
  title: string;
  partnerPhotos?: Array<{ id: string; poseNumber: number }>;
  referenceName?: string;
  onSubmit: (photos: Blob[]) => Promise<void>;
  busy?: boolean;
};

export function PhotoCapture({ title, partnerPhotos, referenceName = "YOUR OTHER HALF", onSubmit, busy = false }: Props) {
  const {
    videoRef, devices, deviceId, setDeviceId, error: cameraError,
    active, facingMode, start, switchCamera
  } = useCamera();
  const [images, setImages] = useState<Array<Blob | null>>([null, null, null, null]);
  const [captureIndex, setCaptureIndex] = useState(0);
  const [retaking, setRetaking] = useState(false);
  const [ratio, setRatio] = useState("4:3");
  const [showGuide, setShowGuide] = useState(true);
  const [guideOpacity, setGuideOpacity] = useState(0.38);
  const [flipGuide, setFlipGuide] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [muted, setMuted] = useState(true);
  const [captureError, setCaptureError] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const complete = images.every((image) => image !== null);
  const referencePhoto = partnerPhotos?.find((photo) => photo.poseNumber === captureIndex + 1);
  const previewUrls = useMemo(
    () => images.map((image) => image ? URL.createObjectURL(image) : null),
    [images]
  );

  useEffect(() => () => {
    previewUrls.forEach((url) => { if (url) URL.revokeObjectURL(url); });
    if (timer.current) clearInterval(timer.current);
  }, [previewUrls]);

  function shutterSound() {
    if (muted) return;
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) return;
    const context = new AudioContextConstructor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.06, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.1);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.1);
    oscillator.onended = () => { void context.close(); };
  }

  async function takePhoto() {
    if (!active) {
      await start(deviceId || undefined);
      return;
    }
    if (!videoRef.current?.videoWidth) {
      setCaptureError("Wait for the camera preview to appear, then try again.");
      return;
    }
    setCaptureError("");
    setCountdown(3);
    let remaining = 3;
    timer.current = setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
        shutterSound();
        return;
      }
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setCountdown(null);
      const video = videoRef.current;
      if (!video?.videoWidth) return;
      const canvas = document.createElement("canvas");
      const [ratioWidth, ratioHeight] = ratio.split(":").map(Number);
      const targetRatio = ratioWidth / ratioHeight;
      const sourceRatio = video.videoWidth / video.videoHeight;
      const cropWidth = sourceRatio > targetRatio ? video.videoHeight * targetRatio : video.videoWidth;
      const cropHeight = sourceRatio > targetRatio ? video.videoHeight : video.videoWidth / targetRatio;
      const sourceX = (video.videoWidth - cropWidth) / 2;
      const sourceY = (video.videoHeight - cropHeight) / 2;
      canvas.width = Math.round(cropWidth);
      canvas.height = Math.round(cropHeight);
      const context = canvas.getContext("2d");
      if (!context) {
        setCaptureError("Your browser couldn't capture this photo. Please try again.");
        return;
      }
      if (facingMode !== "environment") {
        context.translate(canvas.width, 0);
        context.scale(-1, 1);
      }
      context.drawImage(video, sourceX, sourceY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) {
          setCaptureError("Your browser couldn't save this photo. Please try again.");
          return;
        }
        setImages((current) => current.map((image, index) => index === captureIndex ? blob : image));
        setRetaking(false);
        setFlash(true);
        window.setTimeout(() => setFlash(false), 350);
        const nextMissing = images.findIndex((image, index) => image === null && index !== captureIndex);
        if (nextMissing >= 0) setCaptureIndex(nextMissing);
      }, "image/jpeg", 0.94);
    }, 1000);
  }

  function retake(index: number) {
    setCaptureIndex(index);
    setRetaking(images[index] !== null);
    setCaptureError("");
  }

  async function submit() {
    if (!complete) return;
    await onSubmit(images as Blob[]);
  }

  return (
    <section className="capture-layout">
      <div className="capture-instructions">
        <p className="eyebrow">{title}</p>
        <h1 className="serif">{complete ? "A little piece of you." : "Make it a moment."}</h1>
        <p className="fine-print">Four frames. No rush. Your camera photos stay private between the two of you.</p>
        {partnerPhotos && (
          <div className="partner-reference">
            <p className="eyebrow">YOUR OTHER HALF</p>
            <div className="reference-grid">
              {partnerPhotos.map((photo) => (
                <figure className="paper-frame reference-frame" key={photo.id}>
                  <Image src={`/api/media/${photo.id}`} alt={`Their pose ${photo.poseNumber}`} width={450} height={450} unoptimized />
                  <figcaption>{photo.poseNumber}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}
        {complete && !retaking && (
          <button className="pill-button" onClick={submit} disabled={busy}>
            {busy ? "SENDING YOUR HALF…" : "SEND MY FOUR PHOTOS"}
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <div className="capture-studio">
        <div className="camera-stage paper-frame grain" style={{ aspectRatio: ratio.replace(":", " / ") }}>
          <div className="camera-viewport">
            {active ? (
              <video ref={videoRef} className="camera-video" style={{ transform: facingMode === "environment" ? "none" : "scaleX(-1)" }} autoPlay playsInline muted />
            ) : (
              <div className="camera-off">
                <Camera size={35} strokeWidth={1.3} />
                <span>YOUR LITTLE PHOTO BOOTH</span>
              </div>
            )}
            {referencePhoto && showGuide && (
              <Image
                className="pose-overlay"
                src={`/api/media/${referencePhoto.id}`}
                alt=""
                aria-hidden="true"
                fill
                sizes="(max-width: 800px) 100vw, 65vw"
                unoptimized
                style={{ opacity: guideOpacity, transform: flipGuide ? "scaleX(-1)" : undefined }}
              />
            )}
            {referencePhoto && (
              <span className="guide-badge">{referenceName} · FRAME {captureIndex + 1}</span>
            )}
            {countdown !== null && <div className="countdown">{countdown}</div>}
            {flash && <div className="flash-overlay" />}
            <button className="sound-toggle" aria-label={muted ? "Turn shutter sound on" : "Mute shutter sound"}
              onClick={() => setMuted((value) => !value)}>
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
          </div>
        </div>
        {referencePhoto && (
          <div className="guide-controls" aria-label="Pose guide controls">
            <button type="button" className="outline-button" onClick={() => setShowGuide((visible) => !visible)}>
              {showGuide ? <EyeOff size={14} /> : <Eye size={14} />}
              {showGuide ? "HIDE GUIDE" : "SHOW GUIDE"}
            </button>
            <button type="button" className="outline-button" onClick={() => setFlipGuide((flipped) => !flipped)}>
              {flipGuide ? "UNFLIP GUIDE" : "MIRROR GUIDE"}
            </button>
            <label className="guide-opacity">
              <span>OVERLAY</span>
              <input
                type="range"
                min="0.15"
                max="0.8"
                step="0.05"
                value={guideOpacity}
                onChange={(event) => setGuideOpacity(Number(event.target.value))}
                aria-label="Pose guide opacity"
              />
            </label>
          </div>
        )}
        {referencePhoto && <p className="guide-hint">Line up your face and hands with the faded guide. You can hide or mirror it anytime.</p>}
        <div className="camera-controls">
          <div className="camera-select-wrap">
            <select aria-label="Photo crop ratio" value={ratio} onChange={(event) => setRatio(event.target.value)}>
              <option value="4:3">4:3 CROP</option><option value="1:1">SQUARE CROP</option><option value="3:4">PORTRAIT CROP</option>
            </select>
            <select aria-label="Select camera" disabled={!active || devices.length < 2}
              value={deviceId} onChange={(event) => {
                setDeviceId(event.target.value);
                void start(event.target.value);
              }}>
              {devices.map((device, index) => (
                <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>
              ))}
            </select>
            {active && devices.length > 1 && (
              <button className="outline-button" onClick={() => void switchCamera()}>FLIP</button>
            )}
          </div>
          {(!complete || retaking) && (
            <button className="pill-button" onClick={() => void takePhoto()} disabled={countdown !== null || busy}>
              {active ? `${retaking ? "RETAKE" : "CAPTURE"} FRAME ${captureIndex + 1}` : "ALLOW CAMERA & START"}
              <Camera size={15} />
            </button>
          )}
          {retaking && <button type="button" className="outline-button" onClick={() => setRetaking(false)}>KEEP THIS FRAME</button>}
        </div>
        {(cameraError || captureError) && <p className="error-text" role="alert">{cameraError || captureError}</p>}
        <p className="pose-copy"><span>FRAME {captureIndex + 1} / 4</span>{poses[captureIndex]}</p>
        <div className="captured-grid">
          {images.map((image, index) => (
            <button type="button" className={`captured-frame ${captureIndex === index ? "selected" : ""}`}
              key={index} onClick={() => retake(index)} aria-label={image ? `Retake frame ${index + 1}` : `Select frame ${index + 1}`}>
              {previewUrls[index] ? <Image src={previewUrls[index]!} alt={`Your photo ${index + 1}`} width={400} height={400} unoptimized /> : <span>{index + 1}</span>}
              <small>{image ? <><RefreshCw size={10} /> RETAKE</> : <><Check size={10} /> READY</>}</small>
            </button>
          ))}
        </div>
      </div>
      <style jsx>{`
        .capture-layout { display:grid; grid-template-columns:minmax(0,.75fr) minmax(0,1.25fr); gap:64px; align-items:start; }
        .capture-layout > * { min-width:0; }
        .capture-instructions { padding-top:32px; }
        .capture-instructions h1 { font-size:clamp(2.6rem,6vw,4.7rem); line-height:.97; font-weight:400; margin:18px 0; letter-spacing:-.055em; }
        .capture-instructions .fine-print { max-width:330px; margin-bottom:28px; }
        .camera-stage { position:relative; overflow:hidden; aspect-ratio:4/3; background:#282323; }
        .camera-viewport { position:absolute; inset:0; overflow:hidden; display:grid; place-items:center; }
        .camera-video { width:100%; height:100%; object-fit:cover; }
        .pose-overlay { z-index:1; object-fit:cover; filter:grayscale(1); pointer-events:none; }
        .guide-badge { position:absolute; z-index:2; top:10px; left:10px; max-width:calc(100% - 20px); overflow:hidden; padding:7px 9px; background:rgba(255,250,243,.88); font-size:.5rem; letter-spacing:.1em; text-overflow:ellipsis; white-space:nowrap; }
        .guide-controls { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:12px 0 7px; }
        .guide-controls .outline-button { display:inline-flex; min-height:44px; align-items:center; justify-content:center; gap:6px; padding:0 11px; font-size:.56rem; }
        .guide-opacity { display:flex; min-width:130px; flex:1; align-items:center; gap:8px; font-size:.52rem; letter-spacing:.1em; }
        .guide-opacity input { min-width:55px; flex:1; accent-color:var(--rose); }
        .guide-hint { margin:0 0 9px; color:var(--muted); font-size:.68rem; line-height:1.4; }
        .camera-off { display:grid; gap:13px; place-items:center; color:var(--paper); font-size:.65rem; letter-spacing:.16em; }
        .sound-toggle { position:absolute; right:14px; bottom:14px; width:44px; height:44px; border:0; border-radius:50%; background:rgba(255,250,243,.88); display:grid; place-items:center; z-index:2; }
        .countdown { position:absolute; color:white; font-family:Georgia,serif; font-size:clamp(5rem,15vw,10rem); text-shadow:0 3px 24px #000; z-index:2; }
        .flash-overlay { position:absolute; inset:0; background:#fff; z-index:3; pointer-events:none; animation:flash .38s ease-out forwards; }
        .camera-controls { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:15px 0 9px; }
        .camera-select-wrap { display:flex; align-items:center; gap:8px; }
        .camera-select-wrap select { min-height:44px; max-width:220px; border:1px solid rgba(23,22,21,.25); border-radius:20px; padding:9px 14px; background:transparent; font-size:.72rem; }
        .camera-select-wrap select:disabled { opacity:.45; }
        .camera-select-wrap .outline-button { min-height:36px; padding:0 12px; font-size:.62rem; }
        .pose-copy { display:flex; gap:13px; align-items:center; font-family:Georgia,serif; font-size:1.04rem; margin:22px 0 12px; }
        .pose-copy span { flex-shrink:0; }
        .pose-copy span { font:700 .61rem Arial,sans-serif; letter-spacing:.16em; color:var(--muted); }
        .captured-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; }
        .captured-frame { border:0; padding:5px 5px 8px; background:rgba(255,250,243,.58); color:var(--ink); }
        .captured-frame.selected { outline:1px solid var(--ink); }
        .captured-frame img,.captured-frame>span { width:100%; aspect-ratio:1; object-fit:cover; display:grid; place-items:center; background:#e9d8d5; filter:grayscale(1); font-family:Georgia,serif; font-size:1.4rem; }
        .captured-frame small { display:flex; align-items:center; justify-content:center; gap:4px; padding-top:7px; font-size:.52rem; letter-spacing:.1em; }
        .partner-reference { margin:30px 0; }
        .reference-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:8px; margin-top:12px; }
        .reference-frame { padding:5px; margin:0; border-width:5px; position:relative; }
        .reference-frame img { display:block; width:100%; aspect-ratio:1; object-fit:cover; filter:grayscale(1); }
        .reference-frame figcaption { position:absolute; bottom:7px; right:8px; color:white; font-size:.7rem; }
        @media(max-width:800px){.capture-layout{grid-template-columns:minmax(0,1fr);gap:18px}.capture-instructions{display:contents}.capture-instructions>.eyebrow{grid-row:1;margin:0}.capture-instructions>h1{grid-row:2;max-width:520px;margin:6px 0}.capture-instructions>.fine-print{grid-row:3;margin:0}.capture-studio{grid-row:4;width:100%}.partner-reference{grid-row:5;width:100%;max-width:500px}.capture-instructions>.pill-button{grid-row:6;justify-self:start}}
        @media(max-width:480px){.capture-wrap{padding:25px 0 38px}.guide-controls{gap:6px}.guide-controls .outline-button{padding:0 8px;font-size:.5rem}.guide-opacity{flex-basis:100%;min-height:44px}.camera-select-wrap{width:100%;flex-wrap:wrap}.camera-select-wrap select{min-width:0;max-width:none;flex:1 1 125px}.camera-controls{align-items:stretch;flex-direction:column}.camera-controls .pill-button{width:100%}.captured-grid{gap:6px}.captured-frame{padding:3px 3px 6px}.pose-copy{align-items:flex-start;font-size:.95rem;gap:9px}}
      `}</style>
    </section>
  );
}

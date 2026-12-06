"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const selectedDeviceRef = useRef("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [error, setError] = useState("");
  const [active, setActive] = useState(false);
  const [facingMode, setFacingMode] = useState("user");

  useEffect(() => {
    const stream = streamRef.current;
    const video = videoRef.current;
    if (!active || !stream || !video) return;
    video.srcObject = stream;
    void video.play().catch(() => {
      setError("The camera preview could not play. Check your browser permissions and try again.");
    });
  }, [active]);

  useEffect(() => {
    selectedDeviceRef.current = deviceId;
  }, [deviceId]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const videoDevices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "videoinput");
      setDevices(videoDevices);
      if (selectedDeviceRef.current && !videoDevices.some((device) => device.deviceId === selectedDeviceRef.current)) {
        setDeviceId(videoDevices[0]?.deviceId ?? "");
        setError("Your selected camera disconnected. Choose another camera to continue.");
        stop();
      }
    } catch {
      setError("We couldn't list your available cameras. Check browser permissions and try again.");
    }
  }, [stop]);

  const start = useCallback(async (selectedDevice?: string) => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser does not support camera access. Please use a modern browser over HTTPS.");
      return;
    }
    stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: selectedDevice
          ? { deviceId: { exact: selectedDevice }, width: { ideal: 1920 }, height: { ideal: 1440 } }
          : { facingMode: { ideal: "user" }, width: { ideal: 1920 }, height: { ideal: 1440 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const selected = stream.getVideoTracks()[0]?.getSettings().deviceId;
      if (selected) setDeviceId(selected);
      setFacingMode(stream.getVideoTracks()[0]?.getSettings().facingMode ?? "user");
      setActive(true);
      await refreshDevices();
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setError("Your camera disconnected. Reconnect it or select another camera.");
        stop();
      }, { once: true });
    } catch (reason) {
      const name = reason instanceof DOMException ? reason.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setError("Camera access was denied. Allow camera access in your browser settings, then try again.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError("No camera was found. Connect a camera and try again.");
      } else if (name === "NotReadableError" || name === "AbortError") {
        setError("Your camera is in use by another app. Close it there and try again.");
      } else {
        setError("We couldn't start your camera. Check your browser permissions and try again.");
      }
    }
  }, [refreshDevices, stop]);

  const switchCamera = useCallback(async () => {
    if (devices.length < 2) return;
    const index = devices.findIndex((device) => device.deviceId === deviceId);
    const next = devices[(index + 1 + devices.length) % devices.length];
    setDeviceId(next.deviceId);
    await start(next.deviceId);
  }, [deviceId, devices, start]);

  useEffect(() => {
    const onDeviceChange = () => { void refreshDevices(); };
    navigator.mediaDevices?.addEventListener("devicechange", onDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener("devicechange", onDeviceChange);
      stop();
    };
  }, [refreshDevices, stop]);

  return { videoRef, devices, deviceId, setDeviceId, error, active, facingMode, start, stop, switchCamera };
}

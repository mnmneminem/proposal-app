"use client";

export async function uploadPhoto(
  url: string,
  form: FormData,
  onProgress: (progress: number) => void
): Promise<{ ok: boolean; data: { error?: string } }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.withCredentials = true;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    request.onload = () => {
      let data: { error?: string } = {};
      try { data = JSON.parse(request.responseText) as { error?: string }; }
      catch { reject(new Error("The server returned an unreadable upload response.")); return; }
      resolve({ ok: request.status >= 200 && request.status < 300, data });
    };
    request.onerror = () => reject(new Error("Network error while uploading. Check your connection and retry."));
    request.onabort = () => reject(new Error("The upload was cancelled."));
    request.send(form);
  });
}

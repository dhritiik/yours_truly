"use client";

import { useRef, useState } from "react";
import { Upload, Music } from "lucide-react";

const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "";
const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET ?? "";
const MAX_MB = 20;

/** Uploads an MP3 (or other audio file) to Cloudinary, which stores audio under "video", and hands back its link. */
export default function AudioUploader({ onUpload }: { onUpload: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  const send = (file: File) => {
    setError("");
    if (!CLOUD_NAME || !UPLOAD_PRESET) return setError("Uploads are not set up yet. Paste a link below instead.");
    if (!file.type.startsWith("audio/")) return setError("Please choose an audio file, such as an MP3.");
    if (file.size > MAX_MB * 1024 * 1024) return setError(`That file is too large (max ${MAX_MB}MB). Try a shorter clip of the song.`);
    const body = new FormData();
    body.append("file", file); body.append("upload_preset", UPLOAD_PRESET); body.append("folder", "yourstruly");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => { setProgress(null); xhr.status === 200 ? onUpload(JSON.parse(xhr.responseText).secure_url) : setError("Upload failed. Please try again."); };
    xhr.onerror = () => { setProgress(null); setError("Network error during upload."); };
    setProgress(0);
    xhr.send(body);
  };

  return (
    <div className="space-y-1">
      <button type="button" disabled={progress !== null} onClick={() => input.current?.click()}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E8E0D8] bg-[#FDFBF7] font-sans text-xs font-medium hover:border-[hsl(43,75%,50%)]/60 disabled:opacity-60">
        {progress === null ? <><Music className="h-4 w-4" /> Upload an MP3 <Upload className="h-3 w-3" /></> : `Uploading… ${progress}%`}
      </button>
      {error && <p className="font-sans text-[11px] text-red-600">{error}</p>}
      <input ref={input} type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); e.target.value = ""; }} />
    </div>
  );
}

"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cldImagePreset, getCrop, setCrop } from "@/lib/cloudinary";
import { largestCrop, moveCrop, resizeCrop, WHOLE, type Crop } from "@/lib/crop";

/** Crops a Cloudinary picture. The upload itself is never changed, so it can be cropped again or shown whole. */
export default function CropDialog({ url, ratio, note, onSave, onClose }: {
  url: string;
  /** Width ÷ height of the frame the picture fills. Null = it is shown whole, so any shape will do. */
  ratio: number | null;
  note: string;
  onSave: (url: string) => void;
  onClose: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [crop, setRect] = useState<Crop | null>(null); // null until the picture has loaded
  const [shape, setShape] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const onLoad = () => {
    const { naturalWidth, naturalHeight } = imgRef.current!;
    const fit = ratio && ratio * naturalHeight / naturalWidth;
    const saved = getCrop(url);
    setShape(fit);
    // Keep the saved crop, unless its frame has changed shape since.
    setRect(saved && (!fit || Math.abs(saved.w / saved.h / fit - 1) < 0.02) ? saved : largestCrop(fit));
  };

  const drag = (e: ReactPointerEvent, at: (x: number, y: number, dx: number, dy: number) => Crop) => {
    e.preventDefault();
    e.stopPropagation();
    const box = imgRef.current!.getBoundingClientRect();
    const el = e.currentTarget as HTMLElement;
    const { clientX, clientY } = e;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (p) => setRect(at((p.clientX - box.left) / box.width, (p.clientY - box.top) / box.height, (p.clientX - clientX) / box.width, (p.clientY - clientY) / box.height));
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
  };

  const pct = (n: number) => `${n * 100}%`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl bg-white font-sans text-[hsl(25,30%,20%)]">
        <DialogTitle className="font-sans text-base">Crop photo</DialogTitle>
        <DialogDescription className="text-xs">Drag a corner to crop, drag the middle to move. {note}</DialogDescription>
        {failed ? <p role="alert" className="text-sm text-red-600">This photo could not be loaded. Check your connection, or upload it again.</p> : (
          <div className="relative mx-auto w-fit select-none overflow-hidden" style={{ touchAction: "none" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={imgRef} src={cldImagePreset(setCrop(url, null), "hero")} alt="The whole photo" draggable={false} onLoad={onLoad} onError={() => setFailed(true)} className="block max-h-[60vh] max-w-full" />
            {crop && (
              <div
                className="absolute cursor-move border-2 border-blue-600"
                style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h), boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)" }}
                onPointerDown={(e) => drag(e, (_x, _y, dx, dy) => moveCrop(crop, dx, dy))}
              >
                {[[false, false], [true, false], [false, true], [true, true]].map(([right, bottom]) => (
                  <div
                    key={`${right}${bottom}`} data-corner={`${bottom ? "bottom" : "top"}-${right ? "right" : "left"}`}
                    className={`absolute h-6 w-6 rounded-full border-2 border-white bg-blue-600 shadow ${right ? "right-0" : "left-0"} ${bottom ? "bottom-0" : "top-0"} ${right === bottom ? "cursor-nwse-resize" : "cursor-nesw-resize"}`}
                    onPointerDown={(e) => drag(e, (x, y) => resizeCrop(crop, right, bottom, x, y, shape))}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        <div className="flex items-center justify-end gap-2 text-sm">
          <button type="button" className="mr-auto text-blue-700" onClick={() => onSave(setCrop(url, null))}>Remove crop</button>
          <button type="button" className="h-9 rounded-full border border-[#E8E0D8] px-4" onClick={onClose}>Cancel</button>
          <button type="button" disabled={!crop} className="h-9 rounded-full bg-blue-600 px-4 text-white disabled:opacity-40" onClick={() => onSave(setCrop(url, crop ?? WHOLE))}>Crop</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

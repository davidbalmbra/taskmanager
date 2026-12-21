"use client";

import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, X } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const noop = () => () => {};

export type ViewerImage = { id: string; fileName: string };

/** True when an attachment can be shown in the image viewer. */
export const isViewableImage = (mimeType: string) => mimeType.startsWith("image/") && mimeType !== "image/svg+xml";

/** Full-screen image viewer. Arrow keys move between images, Escape closes. */
export function ImageViewer({ images, index, onIndex, onClose }: { images: ViewerImage[]; index: number | null; onIndex: (i: number) => void; onClose: () => void }) {
  const open = index !== null && index < images.length;
  const img = open ? images[index] : null;
  const many = images.length > 1;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (many && e.key === "ArrowRight") onIndex((index + 1) % images.length);
      else if (many && e.key === "ArrowLeft") onIndex((index - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, index, many, images.length, onIndex, onClose]);

  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {img && (
        <motion.div
          key="viewer"
          role="dialog"
          aria-modal="true"
          aria-label={img.fileName}
          className="fixed inset-0 z-[60] flex flex-col bg-black/90 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <div className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-200" onClick={(e) => e.stopPropagation()}>
            <span className="min-w-0 flex-1 truncate">{img.fileName}</span>
            {many && <span className="text-xs text-zinc-400">{index! + 1} / {images.length}</span>}
            <a href={`/api/attachments/${img.id}`} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-zinc-300 hover:bg-white/10 hover:text-white" title="Open in new tab"><ExternalLink size={16} /></a>
            <a href={`/api/attachments/${img.id}?download`} className="rounded-lg p-2 text-zinc-300 hover:bg-white/10 hover:text-white" title="Download"><Download size={16} /></a>
            <motion.button whileHover={{ rotate: 90 }} onClick={onClose} className="cursor-pointer rounded-lg p-2 text-zinc-300 hover:bg-white/10 hover:text-white" aria-label="Close"><X size={18} /></motion.button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 pt-0">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.img
                key={img.id}
                src={`/api/attachments/${img.id}`}
                alt={img.fileName}
                onClick={(e) => e.stopPropagation()}
                className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ type: "spring", stiffness: 320, damping: 30 }}
              />
            </AnimatePresence>
            {many && (
              <>
                <button onClick={(e) => { e.stopPropagation(); onIndex((index! - 1 + images.length) % images.length); }} className="absolute left-4 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-black/50 p-2.5 text-zinc-200 hover:bg-black/70 hover:text-white" aria-label="Previous image"><ChevronLeft size={20} /></button>
                <button onClick={(e) => { e.stopPropagation(); onIndex((index! + 1) % images.length); }} className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-black/50 p-2.5 text-zinc-200 hover:bg-black/70 hover:text-white" aria-label="Next image"><ChevronRight size={20} /></button>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

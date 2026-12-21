import { Check, Copy, Download, ImageOff, Maximize2, X } from "lucide-react";
import React, { useEffect, useState } from "react";
import { PhotoAttachment } from "../types";
import { copyImageToClipboard, downloadPhotoAttachment } from "../utils/photoStorage";

interface PhotoLightboxModalProps {
  photo: PhotoAttachment | null;
  onClose: () => void;
  accentColor: string;
}

export const PhotoLightboxModal: React.FC<PhotoLightboxModalProps> = ({
  photo,
  onClose,
  accentColor,
}) => {
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return;
    setCopyFeedback(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [photo, onClose]);

  if (!photo) return null;

  const handleCopy = async () => {
    const res = await copyImageToClipboard(photo.dataUrl);
    setCopyFeedback(res.message);
    window.setTimeout(() => setCopyFeedback(null), 3200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo preview: ${photo.name}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-panel-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-4xl w-full max-h-[90vh] flex flex-col rounded-2xl overflow-hidden cp-glass-card shadow-2xl"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-900 dark:text-white truncate max-w-xs sm:max-w-md">
            {photo.name}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            {copyFeedback && (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {copyFeedback}
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-[#090d16] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" style={{ color: accentColor }} />
              <span>Copy Image</span>
            </button>
            <button
              type="button"
              onClick={() => downloadPhotoAttachment(photo)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close image preview"
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-950/70 flex items-center justify-center p-3 sm:p-5">
          <img
            src={photo.dataUrl}
            alt={photo.name}
            referrerPolicy="no-referrer"
            className="max-h-[72vh] max-w-full object-contain rounded-lg"
          />
        </div>
      </div>
    </div>
  );
};

interface PhotoPreviewStripProps {
  photos: PhotoAttachment[];
  accentColor: string;
  onRemove?: (id: string) => void;
  compact?: boolean;
  showActionButtons?: boolean;
}

export const PhotoPreviewStrip: React.FC<PhotoPreviewStripProps> = ({
  photos,
  accentColor,
  onRemove,
  compact = false,
  showActionButtons = true,
}) => {
  const [lightboxPhoto, setLightboxPhoto] = useState<PhotoAttachment | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  if (photos.length === 0) return null;

  const handleCopy = async (e: React.MouseEvent, photo: PhotoAttachment) => {
    e.stopPropagation();
    const res = await copyImageToClipboard(photo.dataUrl);
    if (res.ok) {
      setCopiedId(photo.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === photo.id ? null : prev)), 2000);
    }
    setToastMsg(res.message);
    window.setTimeout(() => setToastMsg(null), 3200);
  };

  const handleDownload = (e: React.MouseEvent, photo: PhotoAttachment) => {
    e.stopPropagation();
    downloadPhotoAttachment(photo);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((photo) => {
          const isBroken = brokenIds[photo.id];
          const isCopied = copiedId === photo.id;
          return (
            <div
              key={photo.id}
              className={`group relative rounded-lg overflow-hidden border border-slate-300/90 dark:border-white/[0.12] bg-slate-100 dark:bg-[#090d16] shrink-0 ${
                compact ? "w-16 h-16" : "w-24"
              }`}
            >
              <button
                type="button"
                onClick={() => !isBroken && setLightboxPhoto(photo)}
                title={`Zoom ${photo.name}`}
                className={`block w-full ${compact ? "h-16" : "h-16"} overflow-hidden relative focus-visible:outline-none`}
              >
                {isBroken ? (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <ImageOff className="w-4 h-4" />
                  </div>
                ) : (
                  <img
                    src={photo.dataUrl}
                    alt={photo.name}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenIds((prev) => ({ ...prev, [photo.id]: true }))}
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                )}
                <span className="absolute bottom-1 right-1 p-0.5 rounded bg-slate-950/70 text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                  <Maximize2 className="w-2.5 h-2.5" />
                </span>
              </button>

              {onRemove && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(photo.id);
                  }}
                  aria-label={`Remove ${photo.name}`}
                  title="Remove photo"
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-950/80 text-white hover:bg-rose-600 flex items-center justify-center transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              )}

              {showActionButtons && !compact && (
                <div className="flex items-center justify-between gap-1 px-1.5 py-1 border-t border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#090d16]/90">
                  <button
                    type="button"
                    onClick={(e) => void handleCopy(e, photo)}
                    title="Copy Image"
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors"
                  >
                    {isCopied ? (
                      <Check className="w-2.5 h-2.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-2.5 h-2.5" />
                    )}
                    <span>{isCopied ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDownload(e, photo)}
                    title="Download Image"
                    aria-label={`Download ${photo.name}`}
                    className="p-0.5 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </div>
              )}

              {showActionButtons && compact && (
                <div className="absolute bottom-1 left-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => void handleCopy(e, photo)}
                    title="Copy Image"
                    aria-label={`Copy ${photo.name}`}
                    className="p-1 rounded bg-slate-950/80 text-white hover:bg-slate-800"
                  >
                    {isCopied ? (
                      <Check className="w-2.5 h-2.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-2.5 h-2.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDownload(e, photo)}
                    title="Download Image"
                    aria-label={`Download ${photo.name}`}
                    className="p-1 rounded bg-slate-950/80 text-white hover:bg-slate-800"
                  >
                    <Download className="w-2.5 h-2.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {toastMsg && (
        <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          {toastMsg}
        </p>
      )}

      <PhotoLightboxModal
        photo={lightboxPhoto}
        onClose={() => setLightboxPhoto(null)}
        accentColor={accentColor}
      />
    </div>
  );
};

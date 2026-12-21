import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderArchive,
  ShieldCheck,
  X,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { BlockedSiteItem } from "../types";
import { generateExtensionFiles } from "../utils/extensionGenerator";
import { buildZipBlob } from "../utils/zipBuilder";

interface ExtensionExporterModalProps {
  open: boolean;
  onClose: () => void;
  accentColor: string;
  textAccentColor: string;
  sites: BlockedSiteItem[];
}

export const ExtensionExporterModal: React.FC<ExtensionExporterModalProps> = ({
  open,
  onClose,
  accentColor,
  textAccentColor,
  sites,
}) => {
  const [selectedFile, setSelectedFile] = useState<string>("manifest.json");
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  const appOriginUrl =
    typeof window !== "undefined" ? window.location.origin + "/" : "https://commandplan.app/";

  const files = useMemo(
    () => generateExtensionFiles(sites, appOriginUrl),
    [sites, appOriginUrl]
  );

  if (!open) return null;

  const activeFile = files.find((f) => f.name === selectedFile) || files[0];
  const enabledCount = sites.filter((s) => s.enabled).length;

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = () => {
    const zipBlob = buildZipBlob(
      files.map((f) => ({ name: f.name, content: f.content }))
    );
    triggerDownload(zipBlob, "commandplan-focus-shield-extension.zip");
    setDownloadNote(
      "Downloaded commandplan-focus-shield-extension.zip. Unzip it into a folder, then load unpacked in chrome://extensions."
    );
  };

  const handleDownloadSingleFile = (name: string, content: string) => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    triggerDownload(blob, name);
    setDownloadNote(`Downloaded ${name}. Save all extension files into the same folder.`);
  };

  const handleCopyCode = async (name: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedFile(name);
      window.setTimeout(() => {
        setCopiedFile((prev) => (prev === name ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ext-exporter-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 dark:bg-[#05080f]/85 backdrop-blur-sm p-4 no-print"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/[0.1] rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col animate-panel-enter">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 shrink-0" style={{ color: textAccentColor }} />
            <div className="min-w-0">
              <h2 id="ext-exporter-title" className="text-base font-semibold text-slate-900 dark:text-white truncate">
                CommandPlan Browser Blocker Extension (Chrome &amp; Edge)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Manifest V3 extension pre-loaded with {enabledCount} active blocked sites
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close extension exporter"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* 3-Step Install Instructions */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090d16] border border-slate-200 dark:border-white/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  3-Step Laptop Setup
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Standard web tabs cannot intercept other browser tabs for security—this local extension enforces real system-wide Chrome/Edge redirects.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105 whitespace-nowrap shrink-0"
                style={{ backgroundColor: accentColor }}
              >
                <FolderArchive className="w-4 h-4" />
                <span>Download Extension (.zip)</span>
              </button>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-white/[0.06] text-xs">
              <li className="space-y-1">
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  01. Save &amp; unzip folder
                </span>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Download the `.zip` above (or the 3 core files below) and extract them into one folder on your laptop.
                </p>
              </li>
              <li className="space-y-1">
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  02. Enable Developer Mode
                </span>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Open <code className="font-mono-tabular text-slate-800 dark:text-slate-200">chrome://extensions</code> (or <code className="font-mono-tabular text-slate-800 dark:text-slate-200">edge://extensions</code>) and toggle Developer mode on.
                </p>
              </li>
              <li className="space-y-1">
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  03. Click Load unpacked
                </span>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Select your folder. Visiting any blocked domain immediately redirects to the dark Focus Shield screen.
                </p>
              </li>
            </ol>

            {downloadNote && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 pt-1">
                {downloadNote}
              </p>
            )}
          </div>

          {/* Direct Individual File Downloads (Core 3 + Helpers) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Inspect or download individual extension files:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {["manifest.json", "background.js", "blocked.html"].map((fname) => {
                const fileObj = files.find((f) => f.name === fname);
                if (!fileObj) return null;
                return (
                  <button
                    key={fname}
                    type="button"
                    onClick={() => handleDownloadSingleFile(fileObj.name, fileObj.content)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono-tabular font-medium rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-white/25 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" style={{ color: textAccentColor }} />
                    <span>{fname}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* File Code Inspector Tabs */}
          <div className="border border-slate-200 dark:border-white/[0.08] rounded-xl overflow-hidden bg-slate-50 dark:bg-[#090d16]">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-white/[0.08] bg-slate-100/80 dark:bg-[#111827]">
              <div className="flex flex-wrap items-center gap-1">
                {files.slice(0, 4).map((f) => {
                  const active = activeFile.name === f.name;
                  return (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => setSelectedFile(f.name)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono-tabular rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? "bg-white dark:bg-white/[0.1] text-slate-900 dark:text-white font-semibold shadow-xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <FileCode2 className="w-3 h-3" />
                      <span>{f.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {activeFile.name === "blocked.html" && (
                  <button
                    type="button"
                    onClick={() => {
                      const previewBlob = new Blob([activeFile.content], {
                        type: "text/html;charset=utf-8",
                      });
                      const url = URL.createObjectURL(previewBlob);
                      window.open(url, "_blank", "noopener");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Preview blocked.html</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyCode(activeFile.name, activeFile.content)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#090d16] text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white"
                >
                  {copiedFile === activeFile.name ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedFile === activeFile.name ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>

            <pre className="p-4 text-[11px] leading-relaxed font-mono-tabular text-slate-800 dark:text-slate-200 overflow-x-auto max-h-60">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};

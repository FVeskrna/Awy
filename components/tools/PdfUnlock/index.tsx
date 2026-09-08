import React, { useState, useRef } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Upload, FileText, Unlock, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { ToolHeader } from '../shared/ToolHeader';
import { toolRegistry } from '../../../config/toolRegistry';

// pdf-lib does not support adding password protection or decrypting user-password-locked
// PDFs — it can only strip owner-level restrictions from files that are already openable.
// A clear note about this is shown in the UI.

type Status =
  | { type: 'idle' }
  | { type: 'success'; fileName: string }
  | { type: 'error'; message: string }
  | { type: 'not-encrypted' };

export const PdfUnlock: React.FC = () => {
  const tool = toolRegistry.find(t => t.id === 'pdfunlock')!;
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>({ type: 'idle' });
  const [processing, setProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => {
    setFile(f);
    setStatus({ type: 'idle' });
  };

  const handleUnlock = async () => {
    if (!file) return;
    setProcessing(true);
    setStatus({ type: 'idle' });

    try {
      const buffer = await file.arrayBuffer();

      // First try a normal load — succeeds if the PDF is not encrypted
      let isEncrypted = false;
      try {
        const pdf = await PDFDocument.load(buffer);
        if (!pdf.isEncrypted) {
          setStatus({ type: 'not-encrypted' });
          setProcessing(false);
          return;
        }
      } catch {
        // EncryptedPDFError — file is encrypted
        isEncrypted = true;
      }

      if (!isEncrypted) {
        setStatus({ type: 'not-encrypted' });
        setProcessing(false);
        return;
      }

      // Try loading with ignoreEncryption to strip owner-level restrictions.
      // This works for PDFs that are openable without a password (owner-restricted only).
      // It will NOT properly unlock PDFs that require a password to open — those will
      // either throw or produce a corrupt output.
      try {
        const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const bytes = await pdf.save();
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `unlocked-${file.name}`;
        a.click();
        URL.revokeObjectURL(url);
        setStatus({ type: 'success', fileName: `unlocked-${file.name}` });
      } catch {
        setStatus({
          type: 'error',
          message:
            'This PDF appears to be locked with a user password (open password). ' +
            'This tool can only remove owner-level restrictions from files that open without a password.',
        });
      }
    } catch {
      setStatus({ type: 'error', message: 'Failed to read the file. Please try again.' });
    }

    setProcessing(false);
  };

  return (
    <div className="flex flex-col h-full bg-workspace-canvas">
      <ToolHeader tool={tool} />
      <div className="flex-1 overflow-y-auto p-4 md:p-8">
        <div className="max-w-2xl mx-auto flex flex-col gap-6">

          {/* Limitation note */}
          <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-2xl">
            <Info size={16} className="text-amber-500 mt-0.5 shrink-0" />
            <div className="text-xs leading-relaxed text-amber-800">
              <span className="font-bold">Limitation: </span>
              This tool removes <span className="font-bold">owner-level restrictions</span> (print disabled, copy disabled, etc.)
              from PDFs that already open without a password.
              It <span className="font-bold">cannot</span> unlock PDFs that require a password to open —
              that would require decryption support not available in the underlying library.
              Adding password protection is also not supported.
            </div>
          </div>

          {/* Drop zone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-workspace-border hover:border-workspace-accent rounded-2xl p-12 flex flex-col items-center justify-center gap-4 bg-white cursor-pointer transition-colors group"
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f?.type === 'application/pdf') handleFile(f);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={e => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = '';
              }}
            />
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Unlock size={32} />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-bold text-workspace-text">
                {file ? file.name : 'Drop a PDF here'}
              </h3>
              <p className="text-workspace-secondary text-sm mt-1">
                {file
                  ? `${(file.size / 1024 / 1024).toFixed(2)} MB · click to change`
                  : 'or click to browse'}
              </p>
            </div>
          </div>

          {/* File picked + action */}
          {file && (
            <div className="bg-white rounded-2xl border border-workspace-border p-6 shadow-sm flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                <FileText size={20} className="text-red-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-workspace-text truncate">{file.name}</p>
                <p className="text-xs text-workspace-secondary">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
              </div>
              <button
                onClick={handleUnlock}
                disabled={processing}
                className="flex items-center gap-2 px-5 py-2.5 bg-workspace-accent text-white rounded-xl text-xs font-bold shadow-lg shadow-workspace-accent/20 hover:opacity-90 disabled:opacity-50 active:scale-95 transition-all shrink-0"
              >
                <Unlock size={14} />
                {processing ? 'Processing…' : 'Remove Restrictions'}
              </button>
            </div>
          )}

          {/* Status messages */}
          {status.type === 'success' && (
            <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl">
              <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
              <p className="text-xs font-bold text-emerald-800">
                Done — <span className="font-normal">{status.fileName}</span> has been downloaded.
              </p>
            </div>
          )}

          {status.type === 'not-encrypted' && (
            <div className="flex items-center gap-3 p-4 bg-blue-50 border border-blue-200 rounded-2xl">
              <Info size={16} className="text-blue-500 shrink-0" />
              <p className="text-xs text-blue-800">This PDF has no encryption or restrictions — nothing to remove.</p>
            </div>
          )}

          {status.type === 'error' && (
            <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-2xl">
              <AlertCircle size={16} className="text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-800">{status.message}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { Upload, FileText, Download, Image, CheckSquare, Square, Loader2 } from 'lucide-react';
import { ToolHeader } from '../shared/ToolHeader';
import { toolRegistry } from '../../../config/toolRegistry';

// Worker is resolved at build time by Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).href;

interface PagePreview {
  pageNum: number;
  dataUrl: string;
  selected: boolean;
}

type Format = 'png' | 'jpeg';

const SCALE = 1.5; // render at 1.5× for reasonable quality

export const PdfToImage: React.FC = () => {
  const tool = toolRegistry.find(t => t.id === 'pdftoimage')!;
  const [pages, setPages] = useState<PagePreview[]>([]);
  const [format, setFormat] = useState<Format>('png');
  const [converting, setConverting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [fileName, setFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadPdf = useCallback(async (file: File) => {
    setConverting(true);
    setPages([]);
    setFileName(file.name.replace(/\.pdf$/i, ''));
    try {
      const buffer = await file.arrayBuffer();
      const typedArray = new Uint8Array(buffer);
      const pdf = await pdfjsLib.getDocument({ data: typedArray }).promise;
      const previews: PagePreview[] = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: SCALE });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d')!;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        previews.push({ pageNum: i, dataUrl: canvas.toDataURL('image/png'), selected: true });
      }

      setPages(previews);
    } catch (e) {
      console.error('Failed to load PDF:', e);
    }
    setConverting(false);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadPdf(file);
    e.target.value = '';
  };

  const togglePage = (pageNum: number) => {
    setPages(prev => prev.map(p => p.pageNum === pageNum ? { ...p, selected: !p.selected } : p));
  };

  const toggleAll = () => {
    const allSelected = pages.every(p => p.selected);
    setPages(prev => prev.map(p => ({ ...p, selected: !allSelected })));
  };

  const downloadPage = async (page: PagePreview) => {
    setDownloadingId(page.pageNum);
    // Re-render at final format to get correct mime type
    const img = new window.Image();
    img.src = page.dataUrl;
    await new Promise(res => { img.onload = res; });
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    if (format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const dataUrl = canvas.toDataURL(mimeType, 0.92);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${fileName}-page-${page.pageNum}.${format}`;
    a.click();
    setDownloadingId(null);
  };

  const downloadSelected = async () => {
    const selected = pages.filter(p => p.selected);
    for (const page of selected) {
      await downloadPage(page);
      // Small delay between downloads so browsers don't block them
      await new Promise(res => setTimeout(res, 150));
    }
  };

  const selectedCount = pages.filter(p => p.selected).length;

  return (
    <div className="flex flex-col h-full bg-workspace-canvas">
      <ToolHeader tool={tool} />
      <div className="flex-1 overflow-y-auto p-4 md:p-8">
        <div className="max-w-4xl mx-auto flex flex-col gap-8">

          {/* Format + Upload row */}
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="flex p-1 bg-workspace-sidebar rounded-xl border border-workspace-border self-start">
              {(['png', 'jpeg'] as Format[]).map(f => (
                <button
                  key={f}
                  onClick={() => setFormat(f)}
                  className={`px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${format === f ? 'bg-white shadow-sm text-workspace-accent' : 'text-workspace-secondary hover:text-workspace-text'}`}
                >
                  {f}
                </button>
              ))}
            </div>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-5 py-2.5 bg-workspace-accent text-white rounded-xl text-xs font-bold shadow-lg shadow-workspace-accent/20 hover:opacity-90 active:scale-95 transition-all"
            >
              <Upload size={14} />
              Upload PDF
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {/* Drop zone — only when no pages loaded */}
          {pages.length === 0 && !converting && (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-workspace-border hover:border-workspace-accent rounded-2xl p-16 flex flex-col items-center justify-center gap-4 cursor-pointer transition-colors group"
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file?.type === 'application/pdf') loadPdf(file);
              }}
            >
              <div className="w-16 h-16 rounded-full bg-violet-50 text-violet-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Image size={32} />
              </div>
              <div className="text-center">
                <h3 className="text-lg font-bold text-workspace-text">Drop a PDF here</h3>
                <p className="text-workspace-secondary text-sm mt-1">or click to browse · converts each page to {format.toUpperCase()}</p>
              </div>
            </div>
          )}

          {/* Loading */}
          {converting && (
            <div className="flex flex-col items-center gap-4 py-16">
              <Loader2 size={32} className="text-workspace-accent animate-spin" />
              <p className="text-sm font-bold text-workspace-secondary">Rendering pages…</p>
            </div>
          )}

          {/* Page grid */}
          {pages.length > 0 && !converting && (
            <>
              {/* Controls bar */}
              <div className="flex items-center justify-between">
                <button
                  onClick={toggleAll}
                  className="flex items-center gap-2 text-xs font-bold text-workspace-secondary hover:text-workspace-text transition-colors"
                >
                  {pages.every(p => p.selected)
                    ? <CheckSquare size={14} className="text-workspace-accent" />
                    : <Square size={14} />}
                  {pages.every(p => p.selected) ? 'Deselect all' : 'Select all'}
                </button>

                <button
                  onClick={downloadSelected}
                  disabled={selectedCount === 0}
                  className="flex items-center gap-2 px-5 py-2.5 bg-workspace-accent text-white rounded-xl text-xs font-bold shadow-lg shadow-workspace-accent/20 hover:opacity-90 disabled:opacity-40 active:scale-95 transition-all"
                >
                  <Download size={14} />
                  Download {selectedCount > 0 ? `${selectedCount} page${selectedCount > 1 ? 's' : ''}` : 'selected'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {pages.map(page => (
                  <div
                    key={page.pageNum}
                    className={`group relative rounded-xl border-2 overflow-hidden cursor-pointer transition-all ${page.selected ? 'border-workspace-accent shadow-md shadow-workspace-accent/10' : 'border-workspace-border/40 hover:border-workspace-border'}`}
                    onClick={() => togglePage(page.pageNum)}
                  >
                    {/* Thumbnail */}
                    <img
                      src={page.dataUrl}
                      alt={`Page ${page.pageNum}`}
                      className="w-full object-cover block"
                    />

                    {/* Overlay */}
                    <div className={`absolute inset-0 transition-colors ${page.selected ? 'bg-workspace-accent/5' : 'bg-transparent group-hover:bg-black/5'}`} />

                    {/* Checkbox */}
                    <div className={`absolute top-2 left-2 w-5 h-5 rounded-md flex items-center justify-center transition-all ${page.selected ? 'bg-workspace-accent' : 'bg-white/80 border border-workspace-border'}`}>
                      {page.selected && <CheckSquare size={12} className="text-white" strokeWidth={3} />}
                    </div>

                    {/* Page number + individual download */}
                    <div className="absolute bottom-0 inset-x-0 flex items-center justify-between px-2 py-1.5 bg-black/40 backdrop-blur-sm">
                      <div className="flex items-center gap-1">
                        <FileText size={9} className="text-white/80" />
                        <span className="text-[9px] font-bold text-white/90 uppercase tracking-wider">p. {page.pageNum}</span>
                      </div>
                      <button
                        onClick={e => { e.stopPropagation(); downloadPage(page); }}
                        disabled={downloadingId === page.pageNum}
                        className="w-5 h-5 flex items-center justify-center rounded bg-white/20 hover:bg-white/40 transition-colors"
                      >
                        {downloadingId === page.pageNum
                          ? <Loader2 size={9} className="text-white animate-spin" />
                          : <Download size={9} className="text-white" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

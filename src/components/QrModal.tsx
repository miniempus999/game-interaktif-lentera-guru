import { useEffect, useRef } from 'react';
import { Download, X } from 'lucide-react';
import { downloadQrPng, renderQrToCanvas } from '../utils/share';

interface QrModalProps {
  url: string;
  roomId: string;
  onClose: () => void;
}

export function QrModal({ url, roomId, onClose }: QrModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (canvasRef.current) {
      void renderQrToCanvas(canvasRef.current, url, 320);
    }
  }, [url]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="text-left">
            <h3 className="text-lg font-extrabold text-white">Barcode Join Siswa</h3>
            <p className="text-xs text-slate-400 font-mono-num">Ruang: {roomId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition cursor-pointer"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-auto inline-block rounded-2xl bg-white p-4 shadow-lg">
          <canvas ref={canvasRef} className="block h-64 w-64" />
        </div>

        <p className="mt-4 break-all rounded-lg bg-slate-950 px-3 py-2 text-xs text-sky-300 font-mono-num">
          {url}
        </p>

        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void downloadQrPng(url, `AES-CLASS-${roomId}.png`)}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400 transition cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Unduh PNG
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

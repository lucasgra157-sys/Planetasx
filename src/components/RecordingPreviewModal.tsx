import React from 'react';
import { Download, RotateCcw, X } from 'lucide-react';
import { RecordedVideoResult } from '../engine/recorder';

interface RecordingPreviewModalProps {
  result: RecordedVideoResult | null;
  onClose: () => void;
}

export const RecordingPreviewModal: React.FC<RecordingPreviewModalProps> = ({
  result,
  onClose,
}) => {
  if (!result) return null;

  const durationSec = Math.max(1, Math.round(result.durationMs / 1000));
  const sizeMb = (result.blob.size / (1024 * 1024)).toFixed(2);
  const fileName = `amigos-planetas-youtube-kids.${result.extension}`;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = result.url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2
              id="preview-modal-title"
              className="font-display text-xl font-bold text-slate-900"
            >
              Vídeo Gravado com Sucesso
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
              Duração: {durationSec}s · Tamanho: {sizeMb} MB · Formato: {result.extension.toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            aria-label="Fechar janela"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 bg-slate-900 flex items-center justify-center">
          <video
            src={result.url}
            controls
            autoPlay
            loop
            className="max-h-[60vh] w-auto rounded-xl border border-slate-700 bg-black"
          />
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Pronto para enviar ao YouTube Kids ou editar no seu editor favorito.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Gravar Outro</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Vídeo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

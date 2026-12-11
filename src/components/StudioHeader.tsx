import React from 'react';
import { Video, Square } from 'lucide-react';

export type WorkspaceTab = 'studio' | 'storyboard' | 'seo' | 'sheet';

interface StudioHeaderProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  isRecording: boolean;
  isPlayingStoryboard: boolean;
  countdown: number | null;
  recordingSeconds: number;
  onToggleRecord: () => void;
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  activeTab,
  onSelectTab,
  isRecording,
  isPlayingStoryboard,
  countdown,
  recordingSeconds,
  onToggleRecord,
}) => {
  const tabs: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'studio', label: 'Estúdio ao Vivo' },
    { id: 'storyboard', label: 'Roteiro (até 5 min)' },
    { id: 'seo', label: 'SEO e Thumbnail' },
    { id: 'sheet', label: 'Ficha do Amigo' },
  ];

  return (
    <header className="bg-white border-b border-slate-200 px-6 py-3.5">
      <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('studio');
          }}
          className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Amigos Planetas
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-semibold">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {isRecording && (
            <span className="font-mono-num text-sm font-bold text-rose-600 flex items-center gap-2 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              REC {formatTimer(recordingSeconds)}
            </span>
          )}
          <button
            type="button"
            disabled={countdown !== null}
            onClick={onToggleRecord}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isRecording
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            } disabled:opacity-60`}
          >
            {isRecording ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>{isPlayingStoryboard ? 'Parar Roteiro' : 'Parar Gravação'}</span>
              </>
            ) : (
              <>
                <Video className="w-4 h-4" />
                <span>{countdown !== null ? `Iniciando ${countdown}…` : 'Gravar Vídeo'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile tab strip */}
      <div className="flex md:hidden items-center gap-4 mt-3 pt-2 border-t border-slate-100 overflow-x-auto">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`py-1 text-sm font-semibold border-b-2 whitespace-nowrap shrink-0 ${
                active
                  ? 'border-blue-600 text-slate-900'
                  : 'border-transparent text-slate-500'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};

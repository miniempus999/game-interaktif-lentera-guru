import { useState } from 'react';
import {
  Anchor,
  Building2,
  ChevronDown,
  ChevronUp,
  Coins,
  FileText,
  Gamepad2,
  LayoutDashboard,
  ShoppingBag,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SOCIAL_EMOJIS } from '../data/defaults';
import type { BuildingConfig, GamePhase, MiniGameKind, PlayerState } from '../types/aes';
import type { JoystickInput } from '../three/engine';

interface StudentHUDProps {
  mode: 'student' | 'teacher';
  player: PlayerState | null;
  phase: GamePhase;
  remainingSeconds: number;
  subject: string;
  totalBuildings: number;
  nearbyBuilding: BuildingConfig | null;
  nearDock: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
  onOpenBuilding: (b: BuildingConfig) => void;
  onOpenShop: () => void;
  onOpenReflection: () => void;
  onOpenLeaderboard: () => void;
  onOpenMiniGame: (kind: MiniGameKind) => void;
  onTeleportDock: () => void;
  onJump: () => void;
  onEmoji: (emoji: string) => void;
  onJoystick: (input: JoystickInput) => void;
  onBackToTeacher?: () => void;
}

const PHASE_LABELS: Record<GamePhase, string> = {
  waiting: 'Menunggu Guru',
  learning: 'Jelajahi Gedung',
  dock: 'Kumpul di Dermaga',
  racing: 'Balap Perahu!',
  reflection: 'Waktunya Refleksi',
  finished: 'Sesi Selesai',
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function StudentHUD({
  mode,
  player,
  phase,
  remainingSeconds,
  subject,
  totalBuildings,
  nearbyBuilding,
  nearDock,
  soundOn,
  onToggleSound,
  onOpenBuilding,
  onOpenShop,
  onOpenReflection,
  onOpenLeaderboard,
  onOpenMiniGame,
  onTeleportDock,
  onJump,
  onEmoji,
  onJoystick,
  onBackToTeacher,
}: StudentHUDProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top minimal bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 shadow-lg">
          <span className="text-sm font-extrabold tracking-tight text-white whitespace-nowrap">AES CLASS</span>
          <span className="h-4 w-px bg-slate-700" aria-hidden="true" />
          <span className="hidden text-xs font-semibold text-slate-300 truncate max-w-[180px] sm:inline">
            {subject}
          </span>
          <span className="text-xs font-bold text-amber-300 whitespace-nowrap">{PHASE_LABELS[phase]}</span>
          <span className="font-mono-num text-xs font-extrabold text-sky-300 whitespace-nowrap">
            {fmtTime(remainingSeconds)}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {mode === 'student' && player && (
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs font-bold shadow-lg">
              <span className="inline-flex items-center gap-1 text-amber-300 font-mono-num">
                <Coins className="h-3.5 w-3.5" />
                {player.coins}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-sky-300 font-mono-num">{player.score} pts</span>
              <span className="hidden text-slate-600 sm:inline">·</span>
              <span className="hidden text-slate-300 sm:inline font-mono-num">
                {player.visitedBuildings.length}/{totalBuildings}
              </span>
            </div>
          )}

          {mode === 'teacher' && onBackToTeacher && (
            <button
              type="button"
              onClick={onBackToTeacher}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400 transition whitespace-nowrap shadow-lg cursor-pointer"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Panel Guru
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 text-slate-200 hover:bg-slate-800 transition cursor-pointer"
            aria-label={soundOn ? 'Matikan suara' : 'Nyalakan suara'}
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-rose-400" />}
          </button>
        </div>
      </div>

      {/* Center-bottom proximity prompt (only when near a building or dock) */}
      <div className="flex flex-col items-center gap-2">
        {mode === 'student' && nearbyBuilding && phase !== 'racing' && (
          <button
            type="button"
            onClick={() => onOpenBuilding(nearbyBuilding)}
            className="pointer-events-auto inline-flex items-center gap-2.5 rounded-xl border border-sky-400/70 bg-slate-900/95 px-5 py-2.5 text-sm font-extrabold text-white shadow-xl hover:bg-sky-500 hover:text-slate-950 transition cursor-pointer"
          >
            <Building2 className="h-4 w-4 text-sky-400" />
            Buka {nearbyBuilding.name}
          </button>
        )}

        {mode === 'student' && nearDock && phase === 'dock' && (
          <div className="pointer-events-auto rounded-xl border border-amber-400/70 bg-slate-900/95 px-4 py-2 text-xs font-bold text-amber-200 shadow-lg">
            Kamu sudah di dermaga! Menunggu guru memulai balap perahu.
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock */}
        {mode === 'student' && (
          <div className="pointer-events-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="mb-1 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-700/80 bg-slate-900/90 px-3 py-1 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {dockCollapsed ? 'Tampilkan Kontrol' : 'Sembunyikan'}
            </button>

            {!dockCollapsed && (
              <div className="flex max-w-[95vw] flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-900/92 px-3 py-2 shadow-2xl">
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 whitespace-nowrap cursor-pointer"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Toko
                </button>
                <button
                  type="button"
                  onClick={onTeleportDock}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  <Anchor className="h-3.5 w-3.5 text-sky-400" />
                  Dermaga
                </button>
                <button
                  type="button"
                  onClick={onOpenLeaderboard}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  Peringkat
                </button>
                <button
                  type="button"
                  onClick={onOpenReflection}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2 text-xs font-bold text-white hover:bg-purple-500 whitespace-nowrap cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Refleksi
                </button>

                <span className="hidden h-5 w-px bg-slate-700 sm:inline-block" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => onOpenMiniGame('run')}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600/90 px-2.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 whitespace-nowrap cursor-pointer"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  Lari
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMiniGame('car')}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-600/90 px-2.5 py-2 text-xs font-bold text-white hover:bg-rose-500 whitespace-nowrap cursor-pointer"
                >
                  Mobil
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMiniGame('plane')}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600/90 px-2.5 py-2 text-xs font-bold text-white hover:bg-sky-500 whitespace-nowrap cursor-pointer"
                >
                  Pesawat
                </button>

                <span className="hidden h-5 w-px bg-slate-700 md:inline-block" aria-hidden="true" />

                <div className="hidden items-center gap-0.5 md:flex">
                  {SOCIAL_EMOJIS.slice(0, 5).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => onEmoji(em)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-sm hover:bg-slate-800 transition cursor-pointer"
                      aria-label={`Kirim emoji ${em}`}
                    >
                      {em}
                    </button>
                  ))}
                </div>

                {/* Compact directional pad for touch/mouse users */}
                <div className="flex items-center gap-1 pl-1 md:hidden">
                  <button
                    type="button"
                    onPointerDown={() => onJoystick({ x: -1, y: 0 })}
                    onPointerUp={() => onJoystick({ x: 0, y: 0 })}
                    onPointerLeave={() => onJoystick({ x: 0, y: 0 })}
                    className="h-9 w-9 rounded-lg bg-slate-800 text-xs font-bold text-white"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => onJoystick({ x: 0, y: 1 })}
                    onPointerUp={() => onJoystick({ x: 0, y: 0 })}
                    onPointerLeave={() => onJoystick({ x: 0, y: 0 })}
                    className="h-9 w-9 rounded-lg bg-slate-800 text-xs font-bold text-white"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => onJoystick({ x: 0, y: -1 })}
                    onPointerUp={() => onJoystick({ x: 0, y: 0 })}
                    onPointerLeave={() => onJoystick({ x: 0, y: 0 })}
                    className="h-9 w-9 rounded-lg bg-slate-800 text-xs font-bold text-white"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => onJoystick({ x: 1, y: 0 })}
                    onPointerUp={() => onJoystick({ x: 0, y: 0 })}
                    onPointerLeave={() => onJoystick({ x: 0, y: 0 })}
                    className="h-9 w-9 rounded-lg bg-slate-800 text-xs font-bold text-white"
                  >
                    ▶
                  </button>
                  <button
                    type="button"
                    onClick={onJump}
                    className="h-9 rounded-lg bg-slate-700 px-2.5 text-xs font-bold text-white"
                  >
                    Lompat
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, RotateCcw, X, XCircle } from 'lucide-react';
import type { MiniGameKind, MiniGameResult, QuizQuestion } from '../types/aes';
import { AesRaceEngine } from '../three/raceEngine';
import { sfx } from '../utils/audio';
import { loadRaceBest, saveRaceBest } from '../utils/storage';
import { MathText } from './MathText';

interface MiniGameOverlayProps {
  kind: MiniGameKind;
  playerName: string;
  questions: QuizQuestion[];
  onClose: () => void;
  onFinish: (result: MiniGameResult) => void;
}

const META: Record<MiniGameKind, { title: string; subtitle: string; accent: string }> = {
  run: { title: 'Lomba Lari 3D', subtitle: 'Jawab cepat untuk melesat di lintasan atletik', accent: 'bg-emerald-500' },
  car: { title: 'Balap Mobil 3D', subtitle: 'Aktifkan turbo boost dengan jawaban benar', accent: 'bg-rose-500' },
  plane: { title: 'Balap Pesawat 3D', subtitle: 'Terbang melewati ring langit menuju garis finis', accent: 'bg-sky-500' },
};

export function MiniGameOverlay({
  kind,
  playerName,
  questions,
  onClose,
  onFinish,
}: MiniGameOverlayProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AesRaceEngine | null>(null);

  const [qIdx, setQIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [playerPct, setPlayerPct] = useState(0);
  const [bots, setBots] = useState<[number, number, number]>([0, 0, 0]);
  const [feedback, setFeedback] = useState<{ ok: boolean; chosen: number } | null>(null);
  const [finished, setFinished] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bestScore, setBestScore] = useState<number | null>(() => loadRaceBest(kind));

  const safeQuestions = questions.length
    ? questions
    : [
        {
          q: '4 pilar berpikir komputasional meliputi Dekomposisi, Pengenalan Pola, Abstraksi, dan ...',
          options: ['Algoritma', 'Hafalan', 'Menebak', 'Mengulang'] as [string, string, string, string],
          correct: 0,
        },
      ];
  const currentQ = safeQuestions[qIdx % safeQuestions.length];
  const stepPct = Math.max(16, Math.ceil(100 / Math.max(3, safeQuestions.length)));

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new AesRaceEngine(mountRef.current, kind);
    engineRef.current = engine;
    sfx.start();
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [kind]);

  useEffect(() => {
    engineRef.current?.setProgress(playerPct, bots);
  }, [playerPct, bots]);

  useEffect(() => {
    if (finished) return;
    const timer = window.setInterval(() => {
      setElapsedSec((Date.now() - startedAt) / 1000);
      setBots(([b1, b2, b3]) => [
        Math.min(98, b1 + 1.15),
        Math.min(98, b2 + 0.95),
        Math.min(98, b3 + 1.3),
      ]);
    }, 350);
    return () => window.clearInterval(timer);
  }, [finished, startedAt]);

  const handleAnswer = (chosen: number) => {
    if (feedback || finished) return;
    const ok = chosen === currentQ.correct;
    const nextCorrect = ok ? correct + 1 : correct;
    const nextAnswered = answered + 1;
    const nextPct = ok ? Math.min(100, playerPct + stepPct) : Math.min(99, playerPct + 4);

    setFeedback({ ok, chosen });
    setCorrect(nextCorrect);
    setAnswered(nextAnswered);
    setPlayerPct(nextPct);

    if (ok) {
      sfx.correct();
      engineRef.current?.triggerBoost();
    } else {
      sfx.wrong();
    }

    setTimeout(() => {
      setFeedback(null);
      if (nextPct >= 100 || nextAnswered >= safeQuestions.length * 2) {
        const timeSec = Math.max(1, (Date.now() - startedAt) / 1000);
        const rank = 1 + bots.filter((b) => b >= nextPct).length;
        const score = Math.round(nextCorrect * 120 + (rank === 1 ? 150 : rank === 2 ? 90 : 40));
        saveRaceBest(kind, score);
        setBestScore((prev) => (prev === null || score > prev ? score : prev));
        setFinished(true);
        sfx.victory();
        onFinish({
          kind,
          playerName,
          score,
          correct: nextCorrect,
          total: nextAnswered,
          timeSec,
          rank,
          finishedAt: Date.now(),
        });
      } else {
        setQIdx((i) => i + 1);
      }
    }, 650);
  };

  const restart = () => {
    setQIdx(0);
    setCorrect(0);
    setAnswered(0);
    setPlayerPct(0);
    setBots([0, 0, 0]);
    setFeedback(null);
    setFinished(false);
    sfx.start();
  };

  const meta = META[kind];
  const rankNow = 1 + bots.filter((b) => b > playerPct).length;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950">
      {/* 3D Race Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Top HUD */}
      <div className="relative z-10 flex items-center justify-between gap-3 p-4">
        <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2 shadow-lg">
          <div className="text-sm font-extrabold text-white">{meta.title}</div>
          <div className="text-xs text-slate-300">{meta.subtitle}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 text-xs font-bold font-mono-num text-amber-300">
            Posisi #{rankNow} · {elapsedSec.toFixed(1)} dtk · {Math.round(playerPct)}%
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800 cursor-pointer"
            aria-label="Keluar dari lomba"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Progress lanes */}
      <div className="relative z-10 mx-4 w-[min(360px,90vw)] space-y-1.5 rounded-xl border border-slate-700/80 bg-slate-900/85 p-3">
        {[
          { label: `${playerName} (Kamu)`, pct: playerPct, color: 'bg-sky-400' },
          { label: 'Lawan 1', pct: bots[0], color: 'bg-amber-400' },
          { label: 'Lawan 2', pct: bots[1], color: 'bg-emerald-400' },
          { label: 'Lawan 3', pct: bots[2], color: 'bg-rose-400' },
        ].map((lane) => (
          <div key={lane.label} className="flex items-center gap-2">
            <span className="w-24 truncate text-[11px] font-bold text-slate-200">{lane.label}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div className={`h-full ${lane.color} transition-all duration-300`} style={{ width: `${lane.pct}%` }} />
            </div>
          </div>
        ))}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Bottom Question / Finish Card */}
      <div className="relative z-10 mx-auto mb-4 w-[min(760px,94vw)] rounded-2xl border border-slate-700/90 bg-slate-900/94 p-5 shadow-2xl">
        {finished ? (
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <Award className="h-12 w-12 text-amber-400" />
            <h3 className="text-2xl font-extrabold text-white">Finis! Peringkat #{rankNow}</h3>
            <p className="text-sm text-slate-300 font-mono-num">
              Benar {correct}/{answered} · Waktu {elapsedSec.toFixed(1)} dtk
              {bestScore !== null ? ` · Rekor Terbaik ${bestScore} pts` : ''}
            </p>
            <div className="mt-1 flex gap-3">
              <button
                type="button"
                onClick={restart}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Main Lagi
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                Kembali ke Kota
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between text-xs font-bold text-slate-400">
              <span>Pertanyaan #{answered + 1}</span>
              <span className="font-mono-num text-emerald-300">Benar: {correct}</span>
            </div>
            <div className="mb-3.5 rounded-xl bg-slate-950 px-4 py-3 text-sm font-bold text-white sm:text-base">
              <MathText text={currentQ.q} />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {currentQ.options.map((opt, i) => {
                let cls = 'border-slate-700 bg-slate-800 text-slate-100 hover:border-sky-400 hover:bg-slate-700';
                if (feedback) {
                  if (i === currentQ.correct) cls = 'border-emerald-400 bg-emerald-500/20 text-emerald-200';
                  else if (i === feedback.chosen) cls = 'border-rose-400 bg-rose-500/20 text-rose-200';
                  else cls = 'border-slate-800 bg-slate-900 text-slate-500';
                }
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => handleAnswer(i)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-xs font-bold transition sm:text-sm ${cls} ${feedback ? 'cursor-default' : 'cursor-pointer'}`}
                  >
                    <span>
                      <strong className="mr-1.5 font-mono-num">{String.fromCharCode(65 + i)}.</strong>
                      <MathText text={opt} />
                    </span>
                    {feedback && i === currentQ.correct && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                    {feedback && i === feedback.chosen && i !== currentQ.correct && (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

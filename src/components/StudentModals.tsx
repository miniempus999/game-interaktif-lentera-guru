import { useState } from 'react';
import { Award, CheckCircle2, Coins, ShoppingBag, Trophy, X, XCircle } from 'lucide-react';
import { SHOP_ITEMS } from '../data/defaults';
import type { BuildingConfig, PlayerState, QuizQuestion, ReflectionData, ShopItem } from '../types/aes';
import { sfx } from '../utils/audio';
import { MathText } from './MathText';

/* ================= BUILDING MATERIAL + QUIZ + NOTES ================= */

interface BuildingModalProps {
  building: BuildingConfig;
  player: PlayerState;
  onClose: () => void;
  onSaveNote: (buildingId: string, note: string) => void;
  onAnswerQuiz: (building: BuildingConfig, chosenIdx: number, isCorrect: boolean) => void;
}

export function BuildingModal({
  building,
  player,
  onClose,
  onSaveNote,
  onAnswerQuiz,
}: BuildingModalProps) {
  const alreadyAnswered = player.quizAnsweredBuildings.includes(building.id);
  const [tab, setTab] = useState<'materi' | 'kuis' | 'catatan'>('materi');
  const [note, setNote] = useState(player.notes[building.id] || '');
  const [picked, setPicked] = useState<number | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const handlePick = (idx: number) => {
    if (alreadyAnswered || picked !== null) return;
    setPicked(idx);
    const ok = idx === building.quiz.correct;
    if (ok) sfx.coin();
    else sfx.wrong();
    onAnswerQuiz(building, idx, ok);
  };

  const handleSaveNote = () => {
    onSaveNote(building.id, note);
    setSavedFlag(true);
    sfx.click();
    setTimeout(() => setSavedFlag(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4" onClick={onClose}>
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4"
          style={{ background: `linear-gradient(135deg, ${building.color}33, rgba(15,23,42,0.95))` }}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-sky-300">{building.type}</div>
            <h2 className="truncate text-xl font-extrabold text-white">{building.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-slate-800 bg-slate-950/60 px-6 py-2">
          {([
            ['materi', 'Materi'],
            ['kuis', alreadyAnswered ? 'Kuis Koin (Selesai)' : 'Kuis Koin (+1)'],
            ['catatan', 'Catatan Saya'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                tab === key ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="aes-scroll flex-1 overflow-y-auto p-6">
          {tab === 'materi' && (
            <div className="space-y-4">
              {building.image && (
                <img
                  src={building.image}
                  alt={building.name}
                  referrerPolicy="no-referrer"
                  className="max-h-60 w-full rounded-xl object-cover border border-slate-700"
                />
              )}
              <div className="whitespace-pre-line text-sm leading-7 text-slate-200">
                <MathText text={building.content} />
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setTab('kuis')}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300 transition cursor-pointer"
                >
                  <Coins className="h-4 w-4" />
                  {alreadyAnswered ? 'Lihat Soal Kuis' : 'Ambil Tantangan Kuis (+1 Koin)'}
                </button>
              </div>
            </div>
          )}

          {tab === 'kuis' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-4 text-base font-bold text-white">
                <MathText text={building.quiz.q} />
              </div>
              <div className="grid gap-2.5">
                {building.quiz.options.map((opt, idx) => {
                  const showResult = alreadyAnswered || picked !== null;
                  const isCorrect = idx === building.quiz.correct;
                  const isChosen = idx === picked;
                  let cls = 'border-slate-700 bg-slate-800 text-slate-100 hover:border-sky-400 hover:bg-slate-700';
                  if (showResult) {
                    if (isCorrect) cls = 'border-emerald-400 bg-emerald-500/20 text-emerald-200';
                    else if (isChosen) cls = 'border-rose-400 bg-rose-500/20 text-rose-200';
                    else cls = 'border-slate-800 bg-slate-900 text-slate-500';
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={showResult}
                      onClick={() => handlePick(idx)}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${cls} ${showResult ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      <span>
                        <strong className="mr-2 font-mono-num">{String.fromCharCode(65 + idx)}.</strong>
                        <MathText text={opt} />
                      </span>
                      {showResult && isCorrect && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />}
                      {showResult && isChosen && !isCorrect && <XCircle className="h-5 w-5 shrink-0 text-rose-400" />}
                    </button>
                  );
                })}
              </div>
              {alreadyAnswered && picked === null && (
                <p className="text-xs font-semibold text-emerald-300">
                  Kamu sudah menyelesaikan kuis gedung ini sebelumnya.
                </p>
              )}
              {picked !== null && (
                <p className={`text-sm font-bold ${picked === building.quiz.correct ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {picked === building.quiz.correct
                    ? 'Benar! Kamu mendapatkan +1 Koin dan +100 Poin.'
                    : `Kurang tepat. Jawaban yang benar adalah ${String.fromCharCode(65 + building.quiz.correct)}.`}
                </p>
              )}
            </div>
          )}

          {tab === 'catatan' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Catat rangkuman penting dari gedung ini. Guru dapat melihat dan mengunduh catatanmu ke file Word.
              </p>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={6}
                placeholder="Tulis catatan belajarmu di sini..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400 transition cursor-pointer"
                >
                  Simpan Catatan
                </button>
                {savedFlag && <span className="text-xs font-bold text-emerald-300">Catatan tersimpan!</span>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= SHOP MODAL ================= */

interface ShopModalProps {
  player: PlayerState;
  onClose: () => void;
  onBuyOrToggle: (item: ShopItem) => void;
}

export function ShopModal({ player, onClose, onBuyOrToggle }: ShopModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <ShoppingBag className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-lg font-extrabold text-white">Toko Aksesori & Kendaraan</h2>
              <p className="text-xs text-slate-400">
                Koin kamu: <strong className="font-mono-num text-amber-300">{player.coins} koin</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="aes-scroll grid grid-cols-1 gap-3 overflow-y-auto p-6 sm:grid-cols-2">
          {SHOP_ITEMS.map((item) => {
            const owned = player.ownedItems.includes(item.id);
            const equipped = player.equipped[item.slot] === item.id;
            const price = item.price ?? 1;
            const canAfford = player.coins >= price;

            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-4 transition ${
                  equipped
                    ? 'border-sky-400 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-2xl">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{item.name}</div>
                    <div className="text-xs text-slate-400 line-clamp-2">{item.desc}</div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!owned && !canAfford}
                  onClick={() => onBuyOrToggle(item)}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs font-extrabold whitespace-nowrap transition ${
                    equipped
                      ? 'bg-slate-700 text-white hover:bg-slate-600 cursor-pointer'
                      : owned
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                        : canAfford
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {equipped ? 'Lepas' : owned ? 'Pakai' : `${price} Koin`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ================= REFLECTION MODAL ================= */

interface ReflectionModalProps {
  existing?: ReflectionData;
  onClose: () => void;
  onSubmit: (data: ReflectionData) => void;
}

const MOODS = ['Senang sekali', 'Cukup paham', 'Masih bingung', 'Butuh bimbingan'];

export function ReflectionModal({ existing, onClose, onSubmit }: ReflectionModalProps) {
  const [mood, setMood] = useState(existing?.mood || MOODS[0]);
  const [learned, setLearned] = useState(existing?.learned || '');
  const [difficulty, setDifficulty] = useState(existing?.difficulty || '');
  const [feedback, setFeedback] = useState(existing?.feedback || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sfx.correct();
    onSubmit({
      mood,
      learned: learned.trim() || '-',
      difficulty: difficulty.trim() || '-',
      feedback: feedback.trim() || '-',
      submittedAt: Date.now(),
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-white">Refleksi Belajar Hari Ini</h2>
            <p className="text-xs text-slate-400">Ceritakan pengalaman belajarmu agar guru bisa membantu lebih baik.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-300">Bagaimana perasaanmu saat belajar?</label>
          <div className="grid grid-cols-2 gap-2">
            {MOODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                className={`rounded-lg border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  mood === m
                    ? 'border-purple-400 bg-purple-500/20 text-purple-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-300">Hal baru apa yang kamu pelajari?</label>
          <textarea
            value={learned}
            onChange={(e) => setLearned(e.target.value)}
            rows={2}
            required
            placeholder="Contoh: Saya jadi paham 4 pilar berpikir komputasional..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-purple-400 focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-300">Bagian mana yang paling sulit?</label>
          <textarea
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            rows={2}
            placeholder="Opsional..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-purple-400 focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-300">Saran untuk pembelajaran berikutnya</label>
          <input
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Opsional..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-purple-400 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="rounded-xl bg-purple-500 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-purple-400 cursor-pointer"
          >
            Kirim Refleksi
          </button>
        </div>
      </form>
    </div>
  );
}

/* ================= BOAT RACE QUIZ MODAL ================= */

interface BoatRaceQuizProps {
  questions: QuizQuestion[];
  progress: number;
  onAnswer: (qIndex: number, q: QuizQuestion, chosen: number, isCorrect: boolean) => void;
  onClose: () => void;
}

export function BoatRaceQuizModal({ questions, progress, onAnswer, onClose }: BoatRaceQuizProps) {
  const [idx, setIdx] = useState(0);
  const [feedback, setFeedback] = useState<'ok' | 'bad' | null>(null);
  const q = questions[idx % Math.max(1, questions.length)];
  const finished = progress >= 100;

  const pick = (choice: number) => {
    if (feedback || finished || !q) return;
    const isCorrect = choice === q.correct;
    setFeedback(isCorrect ? 'ok' : 'bad');
    if (isCorrect) sfx.correct();
    else sfx.wrong();
    onAnswer(idx % questions.length, q, choice, isCorrect);
    setTimeout(() => {
      setFeedback(null);
      setIdx((v) => v + 1);
    }, 650);
  };

  return (
    <div className="fixed inset-x-0 bottom-4 z-40 mx-auto w-[min(680px,95vw)] rounded-2xl border border-amber-400/60 bg-slate-900/95 p-5 shadow-2xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-amber-400" />
          <span className="text-sm font-extrabold text-white">Balap Perahu menuju Pulau Victory</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono-num text-sm font-extrabold text-amber-300">{Math.round(progress)}%</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            Sembunyi
          </button>
        </div>
      </div>

      <div className="mb-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-amber-400 transition-all duration-300"
          style={{ width: `${Math.min(100, progress)}%` }}
        />
      </div>

      {finished ? (
        <div className="py-3 text-center">
          <Award className="mx-auto mb-2 h-10 w-10 text-amber-400" />
          <div className="text-lg font-extrabold text-emerald-300">Selamat! Kamu tiba di Pulau Victory!</div>
          <p className="mt-1 text-xs text-slate-400">Menunggu siswa lain menyelesaikan lomba atau guru membuka refleksi.</p>
        </div>
      ) : q ? (
        <>
          <div className="mb-3 rounded-xl bg-slate-950 p-3.5 text-sm font-bold text-white">
            <MathText text={q.q} />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {q.options.map((opt, i) => (
              <button
                key={i}
                type="button"
                disabled={Boolean(feedback)}
                onClick={() => pick(i)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-left text-xs font-bold text-slate-100 hover:border-sky-400 hover:bg-slate-700 transition cursor-pointer"
              >
                <span className="mr-1.5 font-mono-num text-sky-300">{String.fromCharCode(65 + i)}.</span>
                <MathText text={opt} />
              </button>
            ))}
          </div>
          {feedback && (
            <div className={`mt-2 text-center text-xs font-extrabold ${feedback === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {feedback === 'ok' ? 'Melaju kencang! +20% progres perahu.' : 'Kurang tepat, coba soal berikutnya.'}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

/* ================= LEADERBOARD MODAL ================= */

interface LeaderboardModalProps {
  players: PlayerState[];
  totalBuildings: number;
  onClose: () => void;
}

export function LeaderboardModal({ players, totalBuildings, onClose }: LeaderboardModalProps) {
  const sorted = [...players].sort((a, b) => b.score - a.score || b.boatProgress - a.boatProgress);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-extrabold text-white">Papan Peringkat Kelas</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="aes-scroll flex-1 space-y-2 overflow-y-auto p-5">
          {sorted.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">Belum ada pemain yang terhubung.</p>
          ) : (
            sorted.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-7 text-center font-mono-num text-sm font-extrabold text-amber-300">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{p.name}</div>
                    <div className="text-xs text-slate-400">
                      Gedung {p.visitedBuildings.length}/{totalBuildings} · Perahu {Math.round(p.boatProgress)}%
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-sm font-extrabold text-sky-300">{p.score} pts</div>
                  <div className="text-xs text-amber-300">{p.coins} koin</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

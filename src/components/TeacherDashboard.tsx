import { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Copy,
  Download,
  Eye,
  FileJson,
  FileText,
  Flag,
  Gamepad2,
  Maximize2,
  Mic,
  MicOff,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shuffle,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { AES_BROKERS, BUILDING_ARCHETYPES } from '../data/defaults';
import type {
  BuildingConfig,
  ConnectionStatus,
  GameConfig,
  GamePhase,
  MiniGameKind,
  MiniGameResult,
  PlayerState,
  QuizQuestion,
} from '../types/aes';
import {
  buildJsonTemplatePrompt,
  exportFullRecapDocx,
  exportNotesDocx,
  exportRaceResultsDocx,
  exportReflectionDocx,
  exportReportDocx,
} from '../utils/docx';
import { buildLongLink, buildShortLink, downloadQrPng, renderQrToCanvas } from '../utils/share';
import { QrModal } from './QrModal';

interface TeacherDashboardProps {
  config: GameConfig;
  roomId: string;
  brokerIdx: number;
  connStatus: ConnectionStatus;
  phase: GamePhase;
  remainingSeconds: number;
  players: PlayerState[];
  raceResults: MiniGameResult[];
  onChangeConfig: (cfg: GameConfig) => void;
  onChangeBroker: (idx: number) => void;
  onResetRoom: () => void;
  onSetPhase: (phase: GamePhase) => void;
  onResetTimer: () => void;
  onLaunchMiniGameAll: (kind: MiniGameKind) => void;
  onSendAnnouncement: (text?: string, audioDataUrl?: string) => void;
  onView3D: (followPlayerId?: string | null) => void;
  onSwitchToStudentTest: () => void;
  onExitLanding: () => void;
}

const PHASE_TEXT: Record<GamePhase, string> = {
  waiting: 'Menunggu Guru Memulai',
  learning: 'Belajar di Kota 3D',
  dock: 'Berkumpul di Dermaga',
  racing: 'Balap Perahu Berlangsung',
  reflection: 'Sesi Refleksi',
  finished: 'Sesi Selesai',
};

const CONN_TEXT: Record<ConnectionStatus, string> = {
  connecting: 'Menyambung ke server...',
  connected: 'Terhubung ke server',
  offline: 'Koneksi terputus',
  error: 'Gagal tersambung',
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function TeacherDashboard({
  config,
  roomId,
  brokerIdx,
  connStatus,
  phase,
  remainingSeconds,
  players,
  raceResults,
  onChangeConfig,
  onChangeBroker,
  onResetRoom,
  onSetPhase,
  onResetTimer,
  onLaunchMiniGameAll,
  onSendAnnouncement,
  onView3D,
  onSwitchToStudentTest,
  onExitLanding,
}: TeacherDashboardProps) {
  const [tab, setTab] = useState<'live' | 'buildings' | 'questions' | 'reports'>('live');
  const [toast, setToast] = useState<string | null>(null);
  const [qrBigOpen, setQrBigOpen] = useState(false);
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [announcementText, setAnnouncementText] = useState('');
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const shortLink = buildShortLink(roomId, brokerIdx);
  const longLink = buildLongLink(roomId, brokerIdx, config);

  useEffect(() => {
    if (tab === 'live' && qrCanvasRef.current) {
      void renderQrToCanvas(qrCanvasRef.current, shortLink, 148);
    }
  }, [tab, shortLink]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(`${label} disalin`);
    } catch {
      flash('Gagal menyalin otomatis');
    }
  };

  const shuffleAnswerKeys = () => {
    const shuffleQ = (q: QuizQuestion): QuizQuestion => {
      const tagged = q.options.map((text, idx) => ({ text, isRight: idx === q.correct }));
      for (let i = tagged.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
      }
      return {
        ...q,
        options: tagged.map((t) => t.text) as [string, string, string, string],
        correct: Math.max(0, tagged.findIndex((t) => t.isRight)),
      };
    };
    onChangeConfig({
      ...config,
      buildings: config.buildings.map((b) => ({ ...b, quiz: shuffleQ(b.quiz) })),
      questions: config.questions.map(shuffleQ),
    });
    flash('Kunci jawaban semua kuis berhasil diacak');
  };

  const addBuilding = () => {
    const idx = config.buildings.length;
    const arch = BUILDING_ARCHETYPES[idx % BUILDING_ARCHETYPES.length];
    const next: BuildingConfig = {
      id: `b_${Date.now().toString(36)}`,
      type: arch.type,
      style: arch.style,
      name: `${arch.type} (Materi ${idx + 1})`,
      color: arch.color,
      image: '',
      content: `Materi untuk ${arch.type}. Edit isi bacaan sesuai mata pelajaran.`,
      quiz: {
        q: `Pertanyaan koin untuk ${arch.type}`,
        options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
        correct: 0,
      },
    };
    onChangeConfig({ ...config, buildings: [...config.buildings, next] });
    flash('Gedung baru ditambahkan');
  };

  const updateBuilding = (idx: number, patch: Partial<BuildingConfig>) => {
    const list = config.buildings.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    onChangeConfig({ ...config, buildings: list });
  };

  const removeBuilding = (idx: number) => {
    if (config.buildings.length <= 1) {
      flash('Minimal harus ada 1 gedung');
      return;
    }
    onChangeConfig({ ...config, buildings: config.buildings.filter((_, i) => i !== idx) });
  };

  const addQuestion = () => {
    const next: QuizQuestion = {
      q: 'Tulis pertanyaan baru di sini...',
      image: '',
      options: ['Opsi A', 'Opsi B', 'Opsi C', 'Opsi D'],
      correct: 0,
    };
    onChangeConfig({ ...config, questions: [...config.questions, next] });
  };

  const updateQuestion = (idx: number, patch: Partial<QuizQuestion>) => {
    const list = config.questions.map((q, i) => (i === idx ? { ...q, ...patch } : q));
    onChangeConfig({ ...config, questions: list });
  };

  const removeQuestion = (idx: number) => {
    if (config.questions.length <= 1) {
      flash('Minimal harus ada 1 soal');
      return;
    }
    onChangeConfig({ ...config, questions: config.questions.filter((_, i) => i !== idx) });
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(jsonText) as GameConfig;
      if (!parsed || !Array.isArray(parsed.buildings) || !parsed.buildings.length) {
        flash('JSON tidak valid: harus memiliki array buildings');
        return;
      }
      onChangeConfig({
        subject: parsed.subject || config.subject,
        gradeLevel: parsed.gradeLevel || config.gradeLevel,
        timerMinutes: Number(parsed.timerMinutes) > 0 ? Number(parsed.timerMinutes) : 30,
        students: Array.isArray(parsed.students) ? parsed.students : config.students,
        buildings: parsed.buildings,
        questions: Array.isArray(parsed.questions) && parsed.questions.length ? parsed.questions : config.questions,
      });
      setJsonModalOpen(false);
      flash('Konfigurasi JSON berhasil dimuat');
    } catch {
      flash('Format JSON tidak valid');
    }
  };

  const toggleMicRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          onSendAnnouncement('Pengumuman suara dari Guru', String(reader.result));
          flash('Rekaman suara terkirim ke siswa');
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      flash('Izin mikrofon tidak tersedia');
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-slate-950/92">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900 px-5 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExitLanding}
            className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-sky-300"
          >
            AES CLASS
          </button>
          <span className="h-5 w-px bg-slate-700" aria-hidden="true" />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-sky-300">{config.subject}</div>
            <div className="text-xs text-slate-400 font-mono-num">
              Ruang {roomId} · {CONN_TEXT[connStatus]}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-right">
            <div className="text-[11px] font-semibold text-amber-300">{PHASE_TEXT[phase]}</div>
            <div className="font-mono-num text-sm font-extrabold text-white">{fmtTime(remainingSeconds)}</div>
          </div>
          <button
            type="button"
            onClick={() => onView3D(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Eye className="h-4 w-4 text-sky-400" />
            Lihat Kota 3D
          </button>
          <button
            type="button"
            onClick={onSwitchToStudentTest}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 whitespace-nowrap cursor-pointer"
          >
            <UserCheck className="h-4 w-4" />
            Uji Jadi Siswa
          </button>
        </div>
      </header>

      {/* Tabs */}
      <nav className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-slate-900/70 px-5 py-2">
        {([
          ['live', 'Sesi Live & Link'],
          ['buildings', `Gedung & Materi (${config.buildings.length})`],
          ['questions', `Soal Lomba (${config.questions.length})`],
          ['reports', `Siswa & Laporan (${players.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
              tab === key ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Body */}
      <main className="aes-scroll flex-1 overflow-y-auto p-5">
        <div className="mx-auto max-w-6xl space-y-6">
          {tab === 'live' && (
            <>
              {/* Phase Controls + Mini-game launcher */}
              <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold text-white">1. Kendali Tahapan Kelas</h2>
                    <button
                      type="button"
                      onClick={onResetTimer}
                      className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      Reset Timer
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => onSetPhase('learning')}
                      className="inline-flex flex-col items-center gap-1 rounded-xl bg-emerald-500 px-3 py-3 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                    >
                      <Play className="h-4 w-4" />
                      Mulai Belajar
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetPhase('dock')}
                      className="inline-flex flex-col items-center gap-1 rounded-xl bg-amber-400 px-3 py-3 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
                    >
                      <Anchor className="h-4 w-4" />
                      Ke Dermaga
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetPhase('racing')}
                      className="inline-flex flex-col items-center gap-1 rounded-xl bg-rose-500 px-3 py-3 text-xs font-extrabold text-white hover:bg-rose-400 cursor-pointer"
                    >
                      <Flag className="h-4 w-4" />
                      Mulai Balap
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetPhase('reflection')}
                      className="inline-flex flex-col items-center gap-1 rounded-xl bg-purple-500 px-3 py-3 text-xs font-extrabold text-white hover:bg-purple-400 cursor-pointer"
                    >
                      <FileText className="h-4 w-4" />
                      Buka Refleksi
                    </button>
                  </div>

                  <div className="border-t border-slate-800 pt-4 space-y-2.5">
                    <h3 className="text-xs font-bold text-slate-300">Kirim Pengumuman ke Semua Siswa</h3>
                    <div className="flex gap-2">
                      <input
                        value={announcementText}
                        onChange={(e) => setAnnouncementText(e.target.value)}
                        placeholder="Tulis pesan singkat untuk siswa..."
                        className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!announcementText.trim()) return;
                          onSendAnnouncement(announcementText.trim());
                          setAnnouncementText('');
                          flash('Pengumuman terkirim');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                        Kirim
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleMicRecord()}
                        className={`inline-flex items-center justify-center rounded-xl px-3.5 py-2.5 text-xs font-bold cursor-pointer ${
                          recording ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                        title={recording ? 'Hentikan & kirim suara' : 'Rekam pengumuman suara'}
                      >
                        {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
                  <h2 className="text-base font-extrabold text-white">2. Luncurkan Mini-Game 3D</h2>
                  <p className="text-xs text-slate-400">
                    Buka lomba serentak di perangkat siswa menggunakan bank soal lomba saat ini.
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {([
                      ['run', 'Lomba Lari', 'bg-emerald-600 hover:bg-emerald-500'],
                      ['car', 'Balap Mobil', 'bg-rose-600 hover:bg-rose-500'],
                      ['plane', 'Balap Pesawat', 'bg-sky-600 hover:bg-sky-500'],
                    ] as const).map(([kind, label, cls]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => {
                          onLaunchMiniGameAll(kind);
                          flash(`Instruksi ${label} dikirim ke siswa`);
                        }}
                        className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-xs font-extrabold text-white transition cursor-pointer ${cls}`}
                      >
                        <Gamepad2 className="h-4 w-4" />
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4 text-xs">
                    <label htmlFor="broker-select" className="font-bold text-slate-300">
                      Server Sinkronisasi:
                    </label>
                    <select
                      id="broker-select"
                      value={brokerIdx}
                      onChange={(e) => onChangeBroker(Number(e.target.value))}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-sky-400 focus:outline-none"
                    >
                      {AES_BROKERS.map((b, i) => (
                        <option key={b.name} value={i}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <span className="text-slate-400">{CONN_TEXT[connStatus]}</span>
                  </div>
                </div>
              </section>

              {/* Share Links & QR */}
              <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <div className="flex flex-col gap-6 md:flex-row md:items-start">
                  <div className="shrink-0 space-y-2 text-center">
                    <div className="mx-auto inline-block rounded-xl bg-white p-2 shadow">
                      <canvas ref={qrCanvasRef} className="block h-36 w-36" />
                    </div>
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQrBigOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        Besar
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadQrPng(shortLink, `AES-CLASS-${roomId}.png`)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PNG
                      </button>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-sky-300">
                        Link Pendek Siswa (materi disinkronkan dari server)
                      </label>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={shortLink}
                          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs font-mono-num text-sky-200 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void copyText(shortLink, 'Link pendek')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400 whitespace-nowrap cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Salin
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">
                        Link Panjang Siswa (memuat seluruh materi & soal di URL)
                      </label>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={longLink}
                          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs font-mono-num text-slate-300 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void copyText(longLink, 'Link panjang')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Salin
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onResetRoom();
                          flash('Ruang & link baru berhasil dibuat');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/90 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reset Link Baru
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setJsonText(JSON.stringify(config, null, 2));
                          setJsonModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        <FileJson className="h-3.5 w-3.5" />
                        Impor / Ekspor JSON
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'buildings' && (
            <section className="space-y-5">
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 md:grid-cols-4">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-400">Mata Pelajaran / Topik</label>
                  <input
                    value={config.subject}
                    onChange={(e) => onChangeConfig({ ...config, subject: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-400">Jenjang</label>
                  <input
                    value={config.gradeLevel}
                    onChange={(e) => onChangeConfig({ ...config, gradeLevel: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-400">Durasi (menit)</label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={config.timerMinutes}
                    onChange={(e) =>
                      onChangeConfig({ ...config, timerMinutes: Math.max(1, Number(e.target.value) || 30) })
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs font-bold text-slate-400">
                    Daftar Nama Siswa (satu nama per baris)
                  </label>
                  <textarea
                    rows={3}
                    value={config.students.join('\n')}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        students: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-white">Daftar Gedung Kota 3D</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={shuffleAnswerKeys}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    Acak Kunci Jawaban
                  </button>
                  <button
                    type="button"
                    onClick={addBuilding}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Gedung
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {config.buildings.map((b, idx) => (
                  <div key={b.id} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-0">
                        <span className="font-mono-num text-xs font-extrabold text-sky-400">G{idx + 1}</span>
                        <input
                          value={b.name}
                          onChange={(e) => updateBuilding(idx, { name: e.target.value })}
                          className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-bold text-white"
                        />
                        <select
                          value={b.style}
                          onChange={(e) => {
                            const arch = BUILDING_ARCHETYPES.find((a) => a.style === e.target.value);
                            if (arch) {
                              updateBuilding(idx, { style: arch.style, type: arch.type, color: arch.color });
                            }
                          }}
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                        >
                          {BUILDING_ARCHETYPES.map((a) => (
                            <option key={a.code} value={a.style}>
                              {a.code} · {a.type}
                            </option>
                          ))}
                        </select>
                        <input
                          type="color"
                          value={b.color}
                          onChange={(e) => updateBuilding(idx, { color: e.target.value })}
                          className="h-8 w-10 cursor-pointer rounded border border-slate-700 bg-slate-950"
                          aria-label="Warna gedung"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeBuilding(idx)}
                        className="rounded-lg bg-rose-500/15 p-2 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                        aria-label="Hapus gedung"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      value={b.content}
                      onChange={(e) => updateBuilding(idx, { content: e.target.value })}
                      placeholder="Isi materi gedung..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs leading-relaxed text-slate-200 focus:border-sky-400 focus:outline-none"
                    />

                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                      <div className="text-xs font-bold text-amber-300">Kuis Koin Gedung</div>
                      <input
                        value={b.quiz.q}
                        onChange={(e) => updateBuilding(idx, { quiz: { ...b.quiz, q: e.target.value } })}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                      />
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {b.quiz.options.map((opt, oi) => (
                          <div key={oi} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`bq_${b.id}`}
                              checked={b.quiz.correct === oi}
                              onChange={() => updateBuilding(idx, { quiz: { ...b.quiz, correct: oi } })}
                            />
                            <input
                              value={opt}
                              onChange={(e) => {
                                const opts = [...b.quiz.options] as [string, string, string, string];
                                opts[oi] = e.target.value;
                                updateBuilding(idx, { quiz: { ...b.quiz, options: opts } });
                              }}
                              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'questions' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-white">Bank Soal Balap & Mini-Game</h2>
                  <p className="text-xs text-slate-400">
                    Digunakan pada Balap Perahu, Lomba Lari, Balap Mobil, dan Balap Pesawat.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(buildJsonTemplatePrompt(config), 'Prompt template AI')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Salin Prompt JSON
                  </button>
                  <button
                    type="button"
                    onClick={addQuestion}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Soal
                  </button>
                </div>
              </div>

              {config.questions.map((q, qi) => (
                <div key={qi} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <div className="flex items-start gap-2">
                    <span className="mt-2 font-mono-num text-xs font-extrabold text-sky-400">#{qi + 1}</span>
                    <input
                      value={q.q}
                      onChange={(e) => updateQuestion(qi, { q: e.target.value })}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={() => removeQuestion(qi)}
                      className="rounded-lg bg-rose-500/15 p-2 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                      aria-label="Hapus soal"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt, oi) => (
                      <div key={oi} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`q_${qi}`}
                          checked={q.correct === oi}
                          onChange={() => updateQuestion(qi, { correct: oi })}
                        />
                        <input
                          value={opt}
                          onChange={(e) => {
                            const opts = [...q.options] as [string, string, string, string];
                            opts[oi] = e.target.value;
                            updateQuestion(qi, { options: opts });
                          }}
                          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          )}

          {tab === 'reports' && (
            <section className="space-y-5">
              {/* DOCX Export Bar */}
              <div className="flex flex-wrap gap-2.5 rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <button
                  type="button"
                  onClick={() => void exportReportDocx(config, players)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Laporan Nilai (.docx)
                </button>
                <button
                  type="button"
                  onClick={() => void exportReflectionDocx(config, players)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-500 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-purple-400 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Laporan Refleksi (.docx)
                </button>
                <button
                  type="button"
                  onClick={() => void exportNotesDocx(config, players)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Catatan Gedung (.docx)
                </button>
                <button
                  type="button"
                  onClick={() => void exportFullRecapDocx(config, players, raceResults)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Rekap Lengkap (.docx)
                </button>
                <button
                  type="button"
                  onClick={() => void exportRaceResultsDocx(config, raceResults)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-100 hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Nilai Lomba (.docx)
                </button>
              </div>

              {/* Live Student Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-950 text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-bold">Nama Siswa</th>
                      <th className="px-4 py-3 font-bold">Skor</th>
                      <th className="px-4 py-3 font-bold">Koin</th>
                      <th className="px-4 py-3 font-bold">Gedung</th>
                      <th className="px-4 py-3 font-bold">Benar/Total</th>
                      <th className="px-4 py-3 font-bold">Perahu</th>
                      <th className="px-4 py-3 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono-num">
                    {players.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center font-sans text-slate-400">
                          Belum ada siswa yang bergabung ke ruang {roomId}.
                        </td>
                      </tr>
                    ) : (
                      players.map((p) => {
                        const correct = p.answers.filter((a) => a.isCorrect).length;
                        return (
                          <tr key={p.id} className="hover:bg-slate-800/40">
                            <td className="px-4 py-3 font-sans font-bold text-white">{p.name}</td>
                            <td className="px-4 py-3 text-sky-300 font-bold">{p.score}</td>
                            <td className="px-4 py-3 text-amber-300">{p.coins}</td>
                            <td className="px-4 py-3 text-slate-300">
                              {p.visitedBuildings.length}/{config.buildings.length}
                            </td>
                            <td className="px-4 py-3 text-emerald-300">
                              {correct}/{p.answers.length}
                            </td>
                            <td className="px-4 py-3 text-slate-300">{Math.round(p.boatProgress)}%</td>
                            <td className="px-4 py-3 text-right font-sans">
                              <button
                                type="button"
                                onClick={() => onView3D(p.id)}
                                className="rounded-lg bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-slate-700 cursor-pointer"
                              >
                                Ikuti 3D
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Reflections & Notes Summary */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-white">Refleksi Masuk</h3>
                  {players.filter((p) => p.reflection).length === 0 ? (
                    <p className="text-xs text-slate-400">Belum ada refleksi yang dikirim siswa.</p>
                  ) : (
                    players
                      .filter((p) => p.reflection)
                      .map((p) => (
                        <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs space-y-1">
                          <div className="flex justify-between font-bold">
                            <span className="text-white">{p.name}</span>
                            <span className="text-purple-300">{p.reflection?.mood}</span>
                          </div>
                          <p className="text-slate-300">{p.reflection?.learned}</p>
                        </div>
                      ))
                  )}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-white">Catatan Gedung Siswa</h3>
                  {players.every((p) => Object.values(p.notes || {}).every((v) => !v.trim())) ? (
                    <p className="text-xs text-slate-400">Belum ada catatan gedung dari siswa.</p>
                  ) : (
                    players.map((p) =>
                      Object.entries(p.notes || {})
                        .filter(([, text]) => text.trim())
                        .map(([bid, text]) => (
                          <div key={`${p.id}_${bid}`} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                            <div className="font-bold text-sky-300">
                              {p.name} · {config.buildings.find((b) => b.id === bid)?.name || bid}
                            </div>
                            <p className="mt-1 text-slate-300">{text}</p>
                          </div>
                        )),
                    )
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-sky-400/50 bg-slate-900 px-4 py-2.5 text-xs font-bold text-sky-200 shadow-2xl">
          {toast}
        </div>
      )}

      {qrBigOpen && <QrModal url={shortLink} roomId={roomId} onClose={() => setQrBigOpen(false)} />}

      {jsonModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
          onClick={() => setJsonModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-white">Impor / Ekspor JSON Konfigurasi</h3>
              <button
                type="button"
                onClick={() => setJsonModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={12}
              className="aes-scroll w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono-num text-xs text-sky-200 focus:border-sky-400 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void copyText(jsonText, 'JSON')}
                className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
              >
                Salin JSON
              </button>
              <button
                type="button"
                onClick={handleImportJson}
                className="rounded-xl bg-sky-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                Terapkan JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

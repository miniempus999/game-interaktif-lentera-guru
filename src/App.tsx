import { useCallback, useEffect, useRef, useState } from 'react';
import { GraduationCap, Play, Users } from 'lucide-react';
import { AVATAR_COLORS, generateRoomId } from './data/defaults';
import type {
  AppRole,
  BuildingConfig,
  ConnectionStatus,
  GameConfig,
  GamePhase,
  MiniGameKind,
  MiniGameResult,
  PlayerState,
  QuizQuestion,
  ReflectionData,
  ShopItem,
  TeacherAnnouncement,
} from './types/aes';
import { AesWorldEngine } from './three/engine';
import { AesMqttBridge } from './utils/mqtt';
import { isSoundEnabled, setSoundEnabled, sfx } from './utils/audio';
import { parseJoinParams } from './utils/share';
import {
  loadBrokerIdx,
  loadRaceResults,
  loadStudentSave,
  loadTeacherConfig,
  loadTeacherRoomId,
  saveBrokerIdx,
  saveRaceResults,
  saveStudentSave,
  saveTeacherConfig,
  saveTeacherRoomId,
} from './utils/storage';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentHUD } from './components/StudentHUD';
import {
  BoatRaceQuizModal,
  BuildingModal,
  LeaderboardModal,
  ReflectionModal,
  ShopModal,
} from './components/StudentModals';
import { MiniGameOverlay } from './components/MiniGameOverlay';

function makeLocalPlayer(name: string, saved?: Partial<PlayerState> | null): PlayerState {
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  return {
    id: `p_${Math.random().toString(36).slice(2, 10)}`,
    name,
    color,
    x: 0,
    y: 0,
    z: 22,
    ry: Math.PI,
    moving: false,
    jumping: false,
    sprinting: false,
    coins: saved?.coins ?? 1,
    score: saved?.score ?? 0,
    boatProgress: saved?.boatProgress ?? 0,
    boatFinished: saved?.boatFinished ?? false,
    visitedBuildings: saved?.visitedBuildings ?? [],
    quizAnsweredBuildings: saved?.quizAnsweredBuildings ?? [],
    equipped: saved?.equipped ?? {},
    ownedItems: saved?.ownedItems ?? [],
    notes: saved?.notes ?? {},
    reflection: saved?.reflection,
    answers: saved?.answers ?? [],
    lastSeen: Date.now(),
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AesWorldEngine | null>(null);
  const mqttRef = useRef<AesMqttBridge | null>(null);

  const [role, setRole] = useState<AppRole>('landing');
  const [teacherPanelOpen, setTeacherPanelOpen] = useState(true);
  const [config, setConfig] = useState<GameConfig>(() => {
    const parsed = parseJoinParams();
    return parsed.cfg || loadTeacherConfig();
  });
  const [roomId, setRoomId] = useState<string>(() => {
    const parsed = parseJoinParams();
    return parsed.roomId || loadTeacherRoomId();
  });
  const [brokerIdx, setBrokerIdx] = useState<number>(() => {
    const parsed = parseJoinParams();
    return parsed.brokerIdx !== null ? parsed.brokerIdx : loadBrokerIdx();
  });
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('connecting');
  const [phase, setPhase] = useState<GamePhase>('waiting');
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => config.timerMinutes * 60);
  const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled());

  const [studentNameInput, setStudentNameInput] = useState<string>('');
  const [studentJoined, setStudentJoined] = useState(false);
  const [localPlayer, setLocalPlayer] = useState<PlayerState | null>(null);
  const [playersMap, setPlayersMap] = useState<Record<string, PlayerState>>({});
  const [raceResults, setRaceResults] = useState<MiniGameResult[]>(() => loadRaceResults());

  const [nearbyBuilding, setNearbyBuilding] = useState<BuildingConfig | null>(null);
  const [nearDock, setNearDock] = useState(false);
  const [activeBuilding, setActiveBuilding] = useState<BuildingConfig | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [boatQuizVisible, setBoatQuizVisible] = useState(true);
  const [activeMiniGame, setActiveMiniGame] = useState<MiniGameKind | null>(null);
  const [announcement, setAnnouncement] = useState<TeacherAnnouncement | null>(null);

  const localPlayerRef = useRef<PlayerState | null>(null);
  const roleRef = useRef<AppRole>(role);
  const roomIdRef = useRef<string>(roomId);
  localPlayerRef.current = localPlayer;
  roleRef.current = role;
  roomIdRef.current = roomId;

  // Auto-open student join if URL includes ?room=
  useEffect(() => {
    const parsed = parseJoinParams();
    if (parsed.roomId) {
      setRole('student');
    }
  }, []);

  // Initialize Three.js World once
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const engine = new AesWorldEngine(canvasMountRef.current, {
      onNearbyBuilding: (b) => setNearbyBuilding(b),
      onNearDock: (near) => setNearDock(near),
      onLocalMove: (pos) => {
        const cur = localPlayerRef.current;
        if (!cur || roleRef.current !== 'student') return;
        const updated: PlayerState = {
          ...cur,
          ...pos,
          lastSeen: Date.now(),
        };
        localPlayerRef.current = updated;
        mqttRef.current?.publishPlayer(updated);
      },
    });
    engineRef.current = engine;
    engine.setConfig(config);
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync config, mode, phase into 3D engine
  useEffect(() => {
    engineRef.current?.setConfig(config);
  }, [config]);

  useEffect(() => {
    engineRef.current?.setMode(role === 'student' && studentJoined ? 'student' : role === 'teacher' ? 'teacher' : 'landing');
  }, [role, studentJoined]);

  useEffect(() => {
    engineRef.current?.setPhase(phase);
    if (phase === 'racing') {
      setBoatQuizVisible(true);
    }
    if (phase === 'reflection' && role === 'student' && studentJoined) {
      setReflectionOpen(true);
    }
  }, [phase, role, studentJoined]);

  useEffect(() => {
    if (localPlayer) {
      engineRef.current?.updateLocalAppearance(localPlayer);
      engineRef.current?.setLocalBoatProgress(localPlayer.boatProgress);
      saveStudentSave(roomId, localPlayer);
    }
  }, [localPlayer, roomId]);

  // Sync remote players into 3D scene
  const playersList = Object.values(playersMap);
  useEffect(() => {
    engineRef.current?.syncRemotePlayers(playersList, localPlayer?.id ?? null);
  }, [playersList, localPlayer?.id]);

  // Initialize MQTT bridge
  useEffect(() => {
    const bridge = new AesMqttBridge({
      onStatus: setConnStatus,
      onConfig: (incoming) => {
        if (roleRef.current === 'student') {
          setConfig(incoming);
        }
      },
      onPhase: (nextPhase, remSec) => {
        if (roleRef.current === 'student') {
          setPhase(nextPhase);
          if (remSec > 0) setRemainingSeconds(remSec);
          sfx.alert();
        }
      },
      onPlayer: (p) => {
        setPlayersMap((prev) => ({ ...prev, [p.id]: p }));
      },
      onRaceCmd: (cmd) => {
        if (roleRef.current === 'student' && (cmd.action === 'start' || cmd.action === 'open')) {
          setActiveMiniGame(cmd.kind);
        } else if (cmd.action === 'stop') {
          setActiveMiniGame(null);
        }
      },
      onRaceResult: (res) => {
        setRaceResults((prev) => {
          const next = [...prev, res].slice(-150);
          saveRaceResults(next);
          return next;
        });
      },
      onAnnouncement: (ann) => {
        if (roleRef.current === 'student') {
          setAnnouncement(ann);
          sfx.alert();
          if (ann.audioDataUrl) {
            try {
              const audio = new Audio(ann.audioDataUrl);
              void audio.play();
            } catch {
              // ignore autoplay restriction
            }
          }
          setTimeout(() => {
            setAnnouncement((cur) => (cur?.id === ann.id ? null : cur));
          }, 7000);
        }
      },
      onRevoke: () => {
        if (roleRef.current === 'student') {
          setAnnouncement({
            id: 'revoked',
            text: 'Guru telah membuat tautan baru. Mohon gunakan link/barcode terbaru.',
            sentAt: Date.now(),
          });
        }
      },
    });
    mqttRef.current = bridge;
    bridge.connect(roomId, brokerIdx);
    return () => {
      bridge.disconnect();
      mqttRef.current = null;
    };
  }, [roomId, brokerIdx]);

  // Countdown timer when learning/dock/racing
  useEffect(() => {
    if (phase !== 'learning' && phase !== 'dock' && phase !== 'racing') return;
    const t = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [phase]);

  // Teacher config changes persist & broadcast
  const handleChangeConfig = useCallback((next: GameConfig) => {
    setConfig(next);
    saveTeacherConfig(next);
    mqttRef.current?.publishConfig(next);
  }, []);

  const handleSetPhase = useCallback(
    (next: GamePhase) => {
      setPhase(next);
      mqttRef.current?.publishPhase(next, remainingSeconds);
      mqttRef.current?.publishConfig(config);
      sfx.start();
    },
    [config, remainingSeconds],
  );

  const handleResetTimer = useCallback(() => {
    const secs = config.timerMinutes * 60;
    setRemainingSeconds(secs);
    mqttRef.current?.publishPhase(phase, secs);
  }, [config.timerMinutes, phase]);

  const handleResetRoom = useCallback(() => {
    mqttRef.current?.publishRevoke();
    const nextRoom = generateRoomId();
    setRoomId(nextRoom);
    saveTeacherRoomId(nextRoom);
    setPlayersMap({});
    setPhase('waiting');
    setRemainingSeconds(config.timerMinutes * 60);
  }, [config.timerMinutes]);

  const handleChangeBroker = useCallback((idx: number) => {
    setBrokerIdx(idx);
    saveBrokerIdx(idx);
  }, []);

  const handleJoinAsStudent = (chosenName: string) => {
    const clean = chosenName.trim() || 'Siswa';
    const saved = loadStudentSave(roomId, clean);
    const p = makeLocalPlayer(clean, saved);
    setLocalPlayer(p);
    setPlayersMap((prev) => ({ ...prev, [p.id]: p }));
    setStudentJoined(true);
    setRole('student');
    mqttRef.current?.publishPlayer(p);
    sfx.correct();
  };

  const updateLocal = useCallback((updater: (cur: PlayerState) => PlayerState) => {
    setLocalPlayer((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      setPlayersMap((m) => ({ ...m, [next.id]: next }));
      mqttRef.current?.publishPlayer(next);
      return next;
    });
  }, []);

  const handleOpenBuilding = useCallback(
    (b: BuildingConfig) => {
      setActiveBuilding(b);
      updateLocal((p) =>
        p.visitedBuildings.includes(b.id)
          ? p
          : { ...p, visitedBuildings: [...p.visitedBuildings, b.id], score: p.score + 20 },
      );
      sfx.click();
    },
    [updateLocal],
  );

  const handleSaveNote = useCallback(
    (buildingId: string, note: string) => {
      updateLocal((p) => ({
        ...p,
        notes: { ...p.notes, [buildingId]: note },
      }));
    },
    [updateLocal],
  );

  const handleAnswerBuildingQuiz = useCallback(
    (b: BuildingConfig, chosenIdx: number, isCorrect: boolean) => {
      updateLocal((p) => {
        if (p.quizAnsweredBuildings.includes(b.id)) return p;
        return {
          ...p,
          quizAnsweredBuildings: [...p.quizAnsweredBuildings, b.id],
          coins: isCorrect ? p.coins + 1 : p.coins,
          score: isCorrect ? p.score + 100 : p.score,
          answers: [
            ...p.answers,
            {
              questionIndex: config.buildings.findIndex((x) => x.id === b.id),
              question: b.quiz.q,
              chosen: chosenIdx,
              correct: b.quiz.correct,
              isCorrect,
              source: 'building',
              timestamp: Date.now(),
            },
          ],
        };
      });
    },
    [config.buildings, updateLocal],
  );

  const handleBuyOrToggleShop = useCallback(
    (item: ShopItem) => {
      updateLocal((p) => {
        const owned = p.ownedItems.includes(item.id);
        const equipped = p.equipped[item.slot] === item.id;
        if (equipped) {
          const nextEq = { ...p.equipped };
          delete nextEq[item.slot];
          sfx.click();
          return { ...p, equipped: nextEq };
        }
        if (owned) {
          sfx.click();
          return { ...p, equipped: { ...p.equipped, [item.slot]: item.id } };
        }
        const price = item.price ?? 1;
        if (p.coins < price) return p;
        sfx.buy();
        return {
          ...p,
          coins: p.coins - price,
          ownedItems: [...p.ownedItems, item.id],
          equipped: { ...p.equipped, [item.slot]: item.id },
        };
      });
    },
    [updateLocal],
  );

  const handleSubmitReflection = useCallback(
    (data: ReflectionData) => {
      updateLocal((p) => ({ ...p, reflection: data, score: p.score + 50 }));
      setReflectionOpen(false);
    },
    [updateLocal],
  );

  const handleBoatAnswer = useCallback(
    (qIndex: number, q: QuizQuestion, chosen: number, isCorrect: boolean) => {
      updateLocal((p) => {
        const nextProgress = isCorrect ? Math.min(100, p.boatProgress + 20) : p.boatProgress;
        const finished = nextProgress >= 100;
        if (finished && !p.boatFinished) sfx.victory();
        return {
          ...p,
          boatProgress: nextProgress,
          boatFinished: finished,
          score: isCorrect ? p.score + 80 : p.score,
          coins: finished && !p.boatFinished ? p.coins + 2 : p.coins,
          answers: [
            ...p.answers,
            {
              questionIndex: qIndex,
              question: q.q,
              chosen,
              correct: q.correct,
              isCorrect,
              source: 'boat',
              timestamp: Date.now(),
            },
          ],
        };
      });
    },
    [updateLocal],
  );

  const handleMiniGameFinish = useCallback(
    (res: MiniGameResult) => {
      setRaceResults((prev) => {
        const next = [...prev, res].slice(-150);
        saveRaceResults(next);
        return next;
      });
      mqttRef.current?.publishRaceResult(res);
      updateLocal((p) => ({
        ...p,
        score: p.score + Math.round(res.score / 2),
        coins: p.coins + (res.rank === 1 ? 2 : 1),
      }));
    },
    [updateLocal],
  );

  const handleEmoji = useCallback(
    (emoji: string) => {
      sfx.click();
      updateLocal((p) => ({ ...p, lastEmoji: emoji, lastEmojiAt: Date.now() }));
    },
    [updateLocal],
  );

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Persistent full-bleed 3D WebGL Canvas */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Landing Screen */}
      {role === 'landing' && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-xl rounded-3xl border border-slate-700/90 bg-slate-900/92 p-7 text-center shadow-2xl">
            <div className="text-xs font-bold tracking-wider text-sky-400">
              KOTA BELAJAR 3D INTERAKTIF
            </div>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              AES CLASS
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-300">
              Jelajahi kota metropolis 3D, baca materi di setiap gedung, kumpulkan koin kuis,
              balap perahu menuju Pulau Victory, dan mainkan tiga mini-game balap.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setRole('teacher');
                  setTeacherPanelOpen(true);
                  sfx.click();
                }}
                className="flex flex-col items-center gap-2 rounded-2xl border border-sky-400/50 bg-sky-500 px-5 py-5 text-slate-950 hover:bg-sky-400 transition cursor-pointer shadow-lg"
              >
                <GraduationCap className="h-7 w-7" />
                <span className="text-base font-extrabold">Panel Guru</span>
                <span className="text-xs font-semibold text-slate-900/80">
                  Atur materi, soal, link & laporan
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRole('student');
                  setStudentJoined(false);
                  sfx.click();
                }}
                className="flex flex-col items-center gap-2 rounded-2xl border border-slate-600 bg-slate-800 px-5 py-5 text-white hover:bg-slate-700 transition cursor-pointer shadow-lg"
              >
                <Users className="h-7 w-7 text-amber-400" />
                <span className="text-base font-extrabold">Masuk Siswa</span>
                <span className="text-xs font-semibold text-slate-300">
                  Pilih nama & mulai petualangan
                </span>
              </button>
            </div>

            <div className="mt-5 text-xs text-slate-400">
              {config.subject} · {config.buildings.length} Gedung · {config.questions.length} Soal Lomba
            </div>
          </div>
        </div>
      )}

      {/* Student Join Card */}
      {role === 'student' && !studentJoined && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div>
              <h2 className="text-xl font-extrabold text-white">Masuk ke Kota Belajar</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {config.subject} · Ruang <span className="font-mono-num text-sky-300">{roomId}</span>
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300">Pilih Namamu</label>
              <div className="aes-scroll grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto">
                {config.students.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => handleJoinAsStudent(name)}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-left text-sm font-bold text-white hover:border-sky-400 hover:bg-slate-800 transition cursor-pointer"
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (studentNameInput.trim()) handleJoinAsStudent(studentNameInput);
              }}
              className="flex gap-2 border-t border-slate-800 pt-3"
            >
              <input
                value={studentNameInput}
                onChange={(e) => setStudentNameInput(e.target.value)}
                placeholder="Atau ketik nama lain..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                Mulai
              </button>
            </form>

            <button
              type="button"
              onClick={() => setRole('landing')}
              className="w-full rounded-xl bg-slate-800 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Kembali ke Awal
            </button>
          </div>
        </div>
      )}

      {/* Teacher Dashboard Overlay */}
      {role === 'teacher' && teacherPanelOpen && (
        <TeacherDashboard
          config={config}
          roomId={roomId}
          brokerIdx={brokerIdx}
          connStatus={connStatus}
          phase={phase}
          remainingSeconds={remainingSeconds}
          players={playersList}
          raceResults={raceResults}
          onChangeConfig={handleChangeConfig}
          onChangeBroker={handleChangeBroker}
          onResetRoom={handleResetRoom}
          onSetPhase={handleSetPhase}
          onResetTimer={handleResetTimer}
          onLaunchMiniGameAll={(kind) => {
            mqttRef.current?.publishConfig(config);
            mqttRef.current?.publishRaceCmd({ kind, action: 'start', startedAt: Date.now() });
          }}
          onSendAnnouncement={(text, audioDataUrl) => {
            mqttRef.current?.publishAnnouncement({
              id: `ann_${Date.now()}`,
              text,
              audioDataUrl,
              sentAt: Date.now(),
            });
          }}
          onView3D={(followId) => {
            engineRef.current?.setFollowPlayer(followId ?? null);
            setTeacherPanelOpen(false);
          }}
          onSwitchToStudentTest={() => {
            setRole('student');
            setStudentJoined(false);
          }}
          onExitLanding={() => setRole('landing')}
        />
      )}

      {/* Live 3D HUD (Student mode OR Teacher 3D Monitor mode) */}
      {((role === 'student' && studentJoined) || (role === 'teacher' && !teacherPanelOpen)) && (
        <StudentHUD
          mode={role === 'teacher' ? 'teacher' : 'student'}
          player={localPlayer}
          phase={phase}
          remainingSeconds={remainingSeconds}
          subject={config.subject}
          totalBuildings={config.buildings.length}
          nearbyBuilding={nearbyBuilding}
          nearDock={nearDock}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          onOpenBuilding={handleOpenBuilding}
          onOpenShop={() => setShopOpen(true)}
          onOpenReflection={() => setReflectionOpen(true)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onOpenMiniGame={(kind) => setActiveMiniGame(kind)}
          onTeleportDock={() => engineRef.current?.teleportToDock()}
          onJump={() => {
            engineRef.current?.triggerJump();
            sfx.jump();
          }}
          onEmoji={handleEmoji}
          onJoystick={(inp) => engineRef.current?.setJoystick(inp)}
          onBackToTeacher={() => setTeacherPanelOpen(true)}
        />
      )}

      {/* Teacher Announcement Toast for Students */}
      {announcement && role === 'student' && (
        <div className="fixed left-1/2 top-20 z-40 w-[min(460px,92vw)] -translate-x-1/2 rounded-2xl border border-amber-400 bg-slate-900/95 px-5 py-3.5 text-center shadow-2xl">
          <div className="text-[11px] font-bold text-amber-300">Pengumuman Guru</div>
          <div className="mt-0.5 text-sm font-bold text-white">{announcement.text}</div>
        </div>
      )}

      {/* Student Interactive Modals */}
      {activeBuilding && localPlayer && (
        <BuildingModal
          building={activeBuilding}
          player={localPlayer}
          onClose={() => setActiveBuilding(null)}
          onSaveNote={handleSaveNote}
          onAnswerQuiz={handleAnswerBuildingQuiz}
        />
      )}

      {shopOpen && localPlayer && (
        <ShopModal
          player={localPlayer}
          onClose={() => setShopOpen(false)}
          onBuyOrToggle={handleBuyOrToggleShop}
        />
      )}

      {reflectionOpen && localPlayer && (
        <ReflectionModal
          existing={localPlayer.reflection}
          onClose={() => setReflectionOpen(false)}
          onSubmit={handleSubmitReflection}
        />
      )}

      {leaderboardOpen && (
        <LeaderboardModal
          players={playersList}
          totalBuildings={config.buildings.length}
          onClose={() => setLeaderboardOpen(false)}
        />
      )}

      {role === 'student' && studentJoined && phase === 'racing' && boatQuizVisible && localPlayer && (
        <BoatRaceQuizModal
          questions={config.questions}
          progress={localPlayer.boatProgress}
          onAnswer={handleBoatAnswer}
          onClose={() => setBoatQuizVisible(false)}
        />
      )}

      {/* Fullscreen 3D Mini-Game Race Overlay */}
      {activeMiniGame && localPlayer && (
        <MiniGameOverlay
          kind={activeMiniGame}
          playerName={localPlayer.name}
          questions={config.questions}
          onClose={() => setActiveMiniGame(null)}
          onFinish={handleMiniGameFinish}
        />
      )}
    </div>
  );
}

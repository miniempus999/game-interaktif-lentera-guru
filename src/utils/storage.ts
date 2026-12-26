import { DEFAULT_GAME_DATA, generateRoomId } from '../data/defaults';
import type { GameConfig, MiniGameKind, MiniGameResult, PlayerState } from '../types/aes';

const KEY_TEACHER_CFG = 'aes_teacher_cfg_v1';
const KEY_TEACHER_ROOM = 'aes_teacher_room_v1';
const KEY_BROKER_IDX = 'aes_bk';
const KEY_RACE_RESULTS = 'aes_race_results_v1';

export function loadTeacherConfig(): GameConfig {
  try {
    const raw = localStorage.getItem(KEY_TEACHER_CFG);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_GAME_DATA)) as GameConfig;
    const parsed = JSON.parse(raw) as Partial<GameConfig>;
    if (!parsed || !Array.isArray(parsed.buildings) || !parsed.buildings.length) {
      return JSON.parse(JSON.stringify(DEFAULT_GAME_DATA)) as GameConfig;
    }
    return {
      subject: parsed.subject || DEFAULT_GAME_DATA.subject,
      gradeLevel: parsed.gradeLevel || DEFAULT_GAME_DATA.gradeLevel,
      timerMinutes: Number(parsed.timerMinutes) > 0 ? Number(parsed.timerMinutes) : 30,
      students: Array.isArray(parsed.students) && parsed.students.length
        ? parsed.students
        : [...DEFAULT_GAME_DATA.students],
      buildings: parsed.buildings,
      questions: Array.isArray(parsed.questions) && parsed.questions.length
        ? parsed.questions
        : [...DEFAULT_GAME_DATA.questions],
    };
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_GAME_DATA)) as GameConfig;
  }
}

export function saveTeacherConfig(cfg: GameConfig): void {
  try {
    localStorage.setItem(KEY_TEACHER_CFG, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

export function loadTeacherRoomId(): string {
  try {
    const existing = localStorage.getItem(KEY_TEACHER_ROOM);
    if (existing && existing.length >= 4) return existing;
    const created = generateRoomId();
    localStorage.setItem(KEY_TEACHER_ROOM, created);
    return created;
  } catch {
    return generateRoomId();
  }
}

export function saveTeacherRoomId(roomId: string): void {
  try {
    localStorage.setItem(KEY_TEACHER_ROOM, roomId);
  } catch {
    // ignore
  }
}

export function loadBrokerIdx(): number {
  try {
    const raw = localStorage.getItem(KEY_BROKER_IDX);
    const n = raw !== null ? parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n >= 0 && n <= 2 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveBrokerIdx(idx: number): void {
  try {
    localStorage.setItem(KEY_BROKER_IDX, String(idx));
  } catch {
    // ignore
  }
}

export function loadStudentSave(roomId: string, name: string): Partial<PlayerState> | null {
  try {
    const raw = localStorage.getItem(`aes_save:${roomId}:${name}`);
    return raw ? (JSON.parse(raw) as Partial<PlayerState>) : null;
  } catch {
    return null;
  }
}

export function saveStudentSave(roomId: string, player: PlayerState): void {
  try {
    const snapshot: Partial<PlayerState> = {
      coins: player.coins,
      score: player.score,
      visitedBuildings: player.visitedBuildings,
      quizAnsweredBuildings: player.quizAnsweredBuildings,
      equipped: player.equipped,
      ownedItems: player.ownedItems,
      notes: player.notes,
      reflection: player.reflection,
      answers: player.answers,
      boatProgress: player.boatProgress,
      boatFinished: player.boatFinished,
    };
    localStorage.setItem(`aes_save:${roomId}:${player.name}`, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

export function loadRaceBest(kind: MiniGameKind): number | null {
  try {
    const raw = localStorage.getItem(`aes_${kind}_best_v1`);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function saveRaceBest(kind: MiniGameKind, score: number): void {
  try {
    const prev = loadRaceBest(kind);
    if (prev === null || score > prev) {
      localStorage.setItem(`aes_${kind}_best_v1`, String(score));
    }
  } catch {
    // ignore
  }
}

export function loadRaceResults(): MiniGameResult[] {
  try {
    const raw = localStorage.getItem(KEY_RACE_RESULTS);
    return raw ? (JSON.parse(raw) as MiniGameResult[]) : [];
  } catch {
    return [];
  }
}

export function saveRaceResults(results: MiniGameResult[]): void {
  try {
    localStorage.setItem(KEY_RACE_RESULTS, JSON.stringify(results.slice(-150)));
  } catch {
    // ignore
  }
}

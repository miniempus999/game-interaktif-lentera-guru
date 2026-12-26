export type GamePhase =
  | 'waiting'
  | 'learning'
  | 'dock'
  | 'racing'
  | 'reflection'
  | 'finished';

export type BuildingStyle =
  | 'library'
  | 'cafe'
  | 'hospital'
  | 'mall'
  | 'office'
  | 'cinema'
  | 'supermarket'
  | 'museum'
  | 'tvstation'
  | 'stadium'
  | 'cityhall'
  | 'hotel'
  | 'bank'
  | 'university'
  | 'opera'
  | 'spacelab'
  | 'firestation'
  | 'police'
  | 'skyport'
  | 'twintower';

export interface BuildingArchetype {
  code: string;
  type: string;
  style: BuildingStyle;
  color: string;
  icon: string;
}

export interface QuizQuestion {
  q: string;
  image?: string;
  options: [string, string, string, string];
  correct: number;
}

export interface BuildingConfig {
  id: string;
  type: string;
  style: BuildingStyle;
  name: string;
  color: string;
  image: string;
  content: string;
  quiz: QuizQuestion;
}

export interface GameConfig {
  subject: string;
  gradeLevel: string;
  timerMinutes: number;
  students: string[];
  buildings: BuildingConfig[];
  questions: QuizQuestion[];
}

export type ShopSlot = 'car' | 'head' | 'face' | 'neck' | 'back' | 'pack' | 'wrist' | 'body';

export interface ShopItem {
  id: string;
  icon: string;
  name: string;
  desc: string;
  slot: ShopSlot;
  price?: number;
}

export interface QuizAnswerLog {
  questionIndex: number;
  question: string;
  chosen: number;
  correct: number;
  isCorrect: boolean;
  source: 'boat' | 'building' | 'run' | 'car' | 'plane';
  timestamp: number;
}

export interface ReflectionData {
  mood: string;
  learned: string;
  difficulty: string;
  feedback: string;
  submittedAt: number;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  ry: number;
  moving: boolean;
  jumping: boolean;
  sprinting: boolean;
  coins: number;
  score: number;
  boatProgress: number; // 0..100
  boatFinished: boolean;
  boatFinishRank?: number;
  visitedBuildings: string[];
  quizAnsweredBuildings: string[];
  equipped: Partial<Record<ShopSlot, string>>;
  ownedItems: string[];
  notes: Record<string, string>;
  reflection?: ReflectionData;
  answers: QuizAnswerLog[];
  lastEmoji?: string;
  lastEmojiAt?: number;
  lastSeen: number;
  inVehicle?: 'car' | 'bus' | null;
}

export type MiniGameKind = 'run' | 'car' | 'plane';

export interface MiniGameResult {
  kind: MiniGameKind;
  playerName: string;
  score: number;
  correct: number;
  total: number;
  timeSec: number;
  rank: number;
  finishedAt: number;
}

export interface LiveRaceCommand {
  kind: MiniGameKind;
  action: 'start' | 'stop' | 'open';
  startedAt: number;
  questionOrder?: number[];
}

export interface BrokerOption {
  name: string;
  url: string;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'offline' | 'error';

export type AppRole = 'landing' | 'teacher' | 'student';

export interface TeacherAnnouncement {
  id: string;
  text?: string;
  audioDataUrl?: string;
  sentAt: number;
}

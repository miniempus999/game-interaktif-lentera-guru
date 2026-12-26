import mqtt, { type MqttClient } from 'mqtt';
import { AES_BROKERS } from '../data/defaults';
import type {
  ConnectionStatus,
  GameConfig,
  GamePhase,
  LiveRaceCommand,
  MiniGameResult,
  PlayerState,
  TeacherAnnouncement,
} from '../types/aes';

export interface MqttHandlers {
  onStatus: (status: ConnectionStatus) => void;
  onConfig: (cfg: GameConfig) => void;
  onPhase: (phase: GamePhase, remainingSeconds: number) => void;
  onPlayer: (player: PlayerState) => void;
  onRaceCmd: (cmd: LiveRaceCommand) => void;
  onRaceResult: (result: MiniGameResult) => void;
  onAnnouncement: (ann: TeacherAnnouncement) => void;
  onRevoke?: () => void;
}

export class AesMqttBridge {
  private client: MqttClient | null = null;
  private roomId = '';
  private base = '';
  private handlers: MqttHandlers;
  private brokerIdx = 0;

  constructor(handlers: MqttHandlers) {
    this.handlers = handlers;
  }

  connect(roomId: string, brokerIdx: number): void {
    this.disconnect();
    this.roomId = roomId;
    this.brokerIdx = Math.max(0, Math.min(AES_BROKERS.length - 1, brokerIdx));
    this.base = `aesclass/v1/${roomId}`;
    this.handlers.onStatus('connecting');

    const broker = AES_BROKERS[this.brokerIdx];
    try {
      const clientId = `aes_${Math.random().toString(16).slice(2, 10)}`;
      this.client = mqtt.connect(broker.url, {
        clientId,
        clean: true,
        connectTimeout: 8000,
        reconnectPeriod: 6000,
      });

      this.client.on('connect', () => {
        this.handlers.onStatus('connected');
        this.client?.subscribe([
          `${this.base}/cfg`,
          `${this.base}/phase`,
          `${this.base}/players/+`,
          `${this.base}/race`,
          `${this.base}/race_res`,
          `${this.base}/ann`,
          `${this.base}/revoke`,
        ]);
      });

      this.client.on('reconnect', () => {
        this.handlers.onStatus('connecting');
      });

      this.client.on('offline', () => {
        this.handlers.onStatus('offline');
      });

      this.client.on('error', () => {
        this.handlers.onStatus('error');
      });

      this.client.on('message', (topic, payloadBuf) => {
        try {
          const text = payloadBuf.toString();
          if (!text) return;
          if (topic === `${this.base}/cfg`) {
            const cfg = JSON.parse(text) as GameConfig;
            if (cfg && Array.isArray(cfg.buildings) && cfg.buildings.length) {
              this.handlers.onConfig(cfg);
            }
          } else if (topic === `${this.base}/phase`) {
            const msg = JSON.parse(text) as { phase: GamePhase; remainingSeconds: number };
            if (msg?.phase) {
              this.handlers.onPhase(msg.phase, Number(msg.remainingSeconds) || 0);
            }
          } else if (topic.startsWith(`${this.base}/players/`)) {
            const p = JSON.parse(text) as PlayerState;
            if (p?.id && p?.name) {
              this.handlers.onPlayer(p);
            }
          } else if (topic === `${this.base}/race`) {
            const cmd = JSON.parse(text) as LiveRaceCommand;
            if (cmd?.kind && cmd?.action) {
              this.handlers.onRaceCmd(cmd);
            }
          } else if (topic === `${this.base}/race_res`) {
            const res = JSON.parse(text) as MiniGameResult;
            if (res?.playerName && res?.kind) {
              this.handlers.onRaceResult(res);
            }
          } else if (topic === `${this.base}/ann`) {
            const ann = JSON.parse(text) as TeacherAnnouncement;
            if (ann?.id) {
              this.handlers.onAnnouncement(ann);
            }
          } else if (topic === `${this.base}/revoke`) {
            this.handlers.onRevoke?.();
          }
        } catch {
          // ignore malformed messages
        }
      });
    } catch {
      this.handlers.onStatus('error');
    }
  }

  disconnect(): void {
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        // ignore
      }
      this.client = null;
    }
  }

  publishConfig(cfg: GameConfig): void {
    if (!this.client?.connected) return;
    this.client.publish(`${this.base}/cfg`, JSON.stringify(cfg), { retain: true, qos: 0 });
  }

  publishPhase(phase: GamePhase, remainingSeconds: number): void {
    if (!this.client?.connected) return;
    this.client.publish(
      `${this.base}/phase`,
      JSON.stringify({ phase, remainingSeconds, ts: Date.now() }),
      { retain: true, qos: 0 },
    );
  }

  publishPlayer(player: PlayerState): void {
    if (!this.client?.connected) return;
    this.client.publish(`${this.base}/players/${player.id}`, JSON.stringify(player), { qos: 0 });
  }

  publishRaceCmd(cmd: LiveRaceCommand): void {
    if (!this.client?.connected) return;
    this.client.publish(`${this.base}/race`, JSON.stringify(cmd), { qos: 0 });
  }

  publishRaceResult(result: MiniGameResult): void {
    if (!this.client?.connected) return;
    this.client.publish(`${this.base}/race_res`, JSON.stringify(result), { qos: 0 });
  }

  publishAnnouncement(ann: TeacherAnnouncement): void {
    if (!this.client?.connected) return;
    this.client.publish(`${this.base}/ann`, JSON.stringify(ann), { qos: 0 });
  }

  publishRevoke(): void {
    if (!this.client?.connected) return;
    this.client.publish(`${this.base}/revoke`, JSON.stringify({ revoked: true, ts: Date.now() }), {
      qos: 0,
    });
  }
}

import LZString from 'lz-string';
import QRCode from 'qrcode';
import type { GameConfig } from '../types/aes';

export function buildShortLink(roomId: string, brokerIdx: number): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomId);
  if (brokerIdx > 0) url.searchParams.set('bk', String(brokerIdx));
  return url.toString();
}

export function buildLongLink(roomId: string, brokerIdx: number, cfg: GameConfig): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomId);
  if (brokerIdx > 0) url.searchParams.set('bk', String(brokerIdx));
  const payload = LZString.compressToEncodedURIComponent(JSON.stringify(cfg));
  url.hash = `data=${payload}`;
  return url.toString();
}

export interface ParsedJoinParams {
  roomId: string | null;
  brokerIdx: number | null;
  cfg: GameConfig | null;
}

export function parseJoinParams(): ParsedJoinParams {
  const search = new URLSearchParams(window.location.search);
  const hashStr = window.location.hash.replace(/^#/, '');
  const hash = new URLSearchParams(hashStr);
  const roomId = search.get('room') || hash.get('room') || null;
  const bkRaw = search.get('bk') || hash.get('bk');
  const brokerIdx = bkRaw !== null ? parseInt(bkRaw, 10) : null;
  let cfg: GameConfig | null = null;
  const dataRaw = hash.get('data');
  if (dataRaw) {
    try {
      const json = LZString.decompressFromEncodedURIComponent(dataRaw);
      if (json) {
        const parsed = JSON.parse(json) as GameConfig;
        if (parsed && Array.isArray(parsed.buildings) && parsed.buildings.length) {
          cfg = parsed;
        }
      }
    } catch {
      cfg = null;
    }
  }
  return {
    roomId,
    brokerIdx: brokerIdx !== null && Number.isFinite(brokerIdx) ? brokerIdx : null,
    cfg,
  };
}

export async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  size = 180,
): Promise<void> {
  await QRCode.toCanvas(canvas, text, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export async function downloadQrPng(text: string, filename = 'aes-class-qr.png'): Promise<void> {
  const dataUrl = await QRCode.toDataURL(text, {
    width: 640,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// Reads Megabonk's local save files (progression.json and stats.json), read-only.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { isRecord } from './util.ts';

// Megabonk's local save encoding (AES-256-CBC, read-only).
const SAVE_KEY = Buffer.from([
  217, 64, 132, 13, 90, 231, 199, 144, 123, 9, 36, 55, 188, 12, 91, 68, 170, 247, 14, 39, 62, 18,
  208, 251, 77, 162, 184, 199, 103, 204, 145, 29,
]);
const SAVE_IV = Buffer.from([55, 134, 78, 241, 92, 36, 188, 10, 203, 198, 14, 57, 120, 239, 31, 6]);

export interface SaveData {
  readonly silver: number;
  readonly shopItems: Readonly<Record<string, number>>;
  readonly achievements: ReadonlySet<string>;
  readonly purchases: ReadonlySet<string>;
  readonly stats: ReadonlyMap<string, number>;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Decodes a Megabonk save file (plain JSON or AES-256-CBC base64). */
export function decodeSaveText(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const cipher = Buffer.from(trimmed, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-cbc', SAVE_KEY, SAVE_IV);
  const plain = Buffer.concat([decipher.update(cipher), decipher.final()]).toString('utf8');
  return JSON.parse(plain);
}

/** Parses already-decoded progression.json and stats.json objects into SaveData. */
export function parseSave(progression: unknown, statsObj: unknown): SaveData | null {
  if (!isRecord(progression)) return null;
  const silver = typeof progression['silver'] === 'number' ? progression['silver'] : 0;

  const shopItems: Record<string, number> = {};
  if (isRecord(progression['shopItems'])) {
    for (const [k, v] of Object.entries(progression['shopItems'])) {
      if (typeof v === 'number') shopItems[k] = v;
    }
  }

  const achievements = new Set<string>();
  if (Array.isArray(progression['achievements'])) {
    for (const a of progression['achievements']) {
      if (typeof a === 'string') achievements.add(a);
    }
  }

  const purchases = new Set<string>();
  if (Array.isArray(progression['purchases'])) {
    for (const p of progression['purchases']) {
      if (typeof p === 'string') purchases.add(norm(p));
    }
  }

  const stats = new Map<string, number>();
  if (isRecord(statsObj) && isRecord(statsObj['stats'])) {
    for (const [k, v] of Object.entries(statsObj['stats'])) {
      if (isRecord(v) && typeof v['value'] === 'number') stats.set(k, v['value']);
    }
  }

  return { silver, shopItems, achievements, purchases, stats };
}

/** Candidate CloudDir folders where Megabonk keeps progression.json and stats.json. */
function cloudDirs(): string[] {
  const home = os.homedir();
  if (process.platform === 'win32') {
    return [path.join(home, 'AppData', 'LocalLow', 'Ved', 'Megabonk', 'Saves', 'CloudDir')];
  }
  return [
    path.join(home, '.config', 'unity3d', 'Ved', 'Megabonk', 'Saves', 'CloudDir'),
    path.join(
      home,
      '.local',
      'share',
      'Steam',
      'steamapps',
      'compatdata',
      '3405340',
      'pfx',
      'drive_c',
      'users',
      'steamuser',
      'AppData',
      'LocalLow',
      'Ved',
      'Megabonk',
      'Saves',
      'CloudDir',
    ),
  ];
}

/** Finds the most recently updated Megabonk save folder containing progression.json, or null. */
export function findSaveDir(): string | null {
  let bestDir: string | null = null;
  let bestTime = -1;
  for (const root of cloudDirs()) {
    let entries: string[];
    try {
      entries = fs.readdirSync(root);
    } catch {
      continue;
    }
    for (const sub of entries) {
      const dir = path.join(root, sub);
      const prog = path.join(dir, 'progression.json');
      try {
        const stat = fs.statSync(prog);
        if (stat.isFile() && stat.mtimeMs > bestTime) {
          bestTime = stat.mtimeMs;
          bestDir = dir;
        }
      } catch {
        // not a save slot folder
      }
    }
  }
  return bestDir;
}

/** Loads progression.json and stats.json from a save folder, or null if unreadable. */
export function loadSave(saveDir: string): SaveData | null {
  try {
    const progText = fs.readFileSync(path.join(saveDir, 'progression.json'), 'utf8');
    const progression = decodeSaveText(progText);
    let statsObj: unknown = null;
    try {
      const statsText = fs.readFileSync(path.join(saveDir, 'stats.json'), 'utf8');
      statsObj = decodeSaveText(statsText);
    } catch {
      // stats.json is optional; progression still works without it
    }
    return parseSave(progression, statsObj);
  } catch {
    return null;
  }
}

/** Combined mtime stamp of progression.json and stats.json, so we only re-read when the game saves. */
export function saveStamp(saveDir: string): string {
  const mtime = (file: string) => {
    try {
      return Math.trunc(fs.statSync(path.join(saveDir, file)).mtimeMs);
    } catch {
      return 0;
    }
  };
  return `${mtime('progression.json')}:${mtime('stats.json')}`;
}

/** Mtime stamp of live.json written by the in-memory bridge, or empty if absent. */
export function liveStamp(liveFile: string): string {
  try {
    const stat = fs.statSync(liveFile);
    return stat.isFile() ? String(Math.trunc(stat.mtimeMs)) : '';
  } catch {
    return '';
  }
}

/** Loads live in-memory progression and stats written by bonkwise-bridge.so, or null. */
export function loadLiveSave(liveFile: string): SaveData | null {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(liveFile, 'utf8'));
    if (!isRecord(parsed)) return null;
    return parseSave(parsed['progression'], parsed['stats']);
  } catch {
    return null;
  }
}

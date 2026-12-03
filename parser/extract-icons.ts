import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_GAME_DIR = 'D:\\SteamLibrary\\steamapps\\common\\Europa Universalis V\\game';

export type IconManifest = Record<string, Record<string, string>>;

export function extractIcons(gameDir: string, outDir: string): IconManifest {
  const scriptPath = path.resolve(import.meta.dirname, 'convert_icons.py');
  try {
    const stdout = execFileSync('python', [scriptPath, gameDir, outDir], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (stdout.trim()) {
      console.log(`[icons] ${stdout.trim()}`);
    }
  } catch (err) {
    console.warn('[icons] Python Pillow conversion failed or unavailable, continuing without icons:', (err as Error).message);
  }

  const manifestPath = path.join(outDir, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as IconManifest;
  }
  return {};
}

// Run standalone if invoked directly
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const gameDir = process.env.EU5_GAME_DIR || process.argv[2] || DEFAULT_GAME_DIR;
  const outDir = path.resolve(process.cwd(), 'public', 'icons');
  extractIcons(gameDir, outDir);
}

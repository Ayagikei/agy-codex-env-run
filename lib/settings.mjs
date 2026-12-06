import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { getSharedStateDir } from './bridge.mjs';

export const DEFAULT_SETTINGS = Object.freeze({ language: 'auto', discoverWorktrees: true, inheritMainEnvConfig: true, externalTerminal: 'auto', autoScrollOutput: true, outputTailLimit: 16384, expandCommandDetails: false });
export const VALID_LANGUAGES = ['auto', 'en', 'zh'];
export const VALID_TERMINALS = ['auto', 'ghostty', 'iterm', 'terminal'];
export const VALID_TAIL_LIMITS = [16384, 32768, 65536];
const choices = { language: VALID_LANGUAGES, externalTerminal: VALID_TERMINALS, outputTailLimit: VALID_TAIL_LIMITS };

export function sanitizeSettings(raw, base = DEFAULT_SETTINGS) {
  const settings = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const value = raw?.[key];
    const valid = choices[key] ? choices[key].includes(value) : typeof value === 'boolean';
    settings[key] = valid ? value : base[key] ?? DEFAULT_SETTINGS[key];
  }
  return settings;
}
export function loadSettings(env = process.env) {
  try {
    return sanitizeSettings(JSON.parse(readFileSync(join(getSharedStateDir(env), 'settings.json'), 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    return { ...DEFAULT_SETTINGS };
  }
}
function persist(settings, env) {
  const dir = getSharedStateDir(env), file = join(dir, 'settings.json'), temp = `${file}.${randomUUID()}`;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    writeFileSync(temp, JSON.stringify(settings, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    renameSync(temp, file);
  } finally { rmSync(temp, { force: true }); }
  return settings;
}
export function saveSettings(patch, env = process.env) {
  return persist(sanitizeSettings(patch, loadSettings(env)), env);
}
export function resetSettings(env = process.env) {
  return persist({ ...DEFAULT_SETTINGS }, env);
}
export function detectAvailableTerminals(platform = process.platform) {
  const options = ['auto'];
  if (platform === 'darwin') {
    for (const [key, app] of [['ghostty', 'Ghostty.app'], ['iterm', 'iTerm.app']]) {
      if (['/Applications', join(homedir(), 'Applications')].some(dir => existsSync(join(dir, app)))) options.push(key);
    }
    options.push('terminal');
  }
  return { platform, options };
}

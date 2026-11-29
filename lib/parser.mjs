import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function splitComment(value) {
  let quote = '';
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (quote === '"' && c === '\\') i++;
    else if (quote) { if (quote === c) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '#') return value.slice(0, i).trimEnd();
  }
  return value;
}
const decode = (s, quote) => quote[0] === "'" ? s : s.replace(/\\(.)/g, (_, c) => ({ n: '\n', r: '\r', t: '\t' })[c] ?? c);
function tripleEnd(s, quote) {
  for (let i = 0; i < s.length; i++) {
    if (quote[0] === '"' && s[i] === '\\') i++;
    else if (s.startsWith(quote, i)) return i;
  }
  return -1;
}
export function parseEnvironmentToml(toml, file) {
  const env = { actions: [], blocks: [], errors: [] };
  const lines = toml.split(/\r?\n/);
  let section = '', block;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimStart();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('[')) {
      section = splitComment(line).trim();
      block = undefined;
      if (/^\[\[\s*actions\s*\]\]$/.test(section)) {
        block = { action: {}, startLine: i + 1, endLine: i + 1 };
        env.blocks.push(block);
      }
      continue;
    }
    const match = /^([\w-]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    const quote = raw.match(/^(?:'''|"""|'|")/)?.[0];
    if (block) block.endLine = i + 1;
    if (!quote) continue;
    let value;
    if (quote.length === 3) {
      const start = i + 1, parts = [];
      let part = raw.slice(3), end;
      while ((end = tripleEnd(part, quote)) < 0) {
        parts.push(part);
        if (++i === lines.length) break;
        part = lines[i];
      }
      if (end < 0) { env.errors.push(`unterminated multi-line string for key "${key}" (starts on line ${start})`); break; }
      parts.push(part.slice(0, end));
      value = parts.join('\n').replace(/^\n/, '').replace(/\n$/, '');
    } else {
      const literal = splitComment(raw).trimEnd();
      if (literal.length < 2 || !literal.endsWith(quote)) { env.errors.push(`unterminated string on line ${i + 1}`); continue; }
      value = literal.slice(1, -1);
    }
    value = decode(value, quote);
    if (block) {
      block.endLine = i + 1;
      if (['name', 'icon', 'command'].includes(key)) block.action[key] = value;
    } else if (section === '' && key === 'name') env.name = value;
    else if (key === 'script' && /^\[\s*(setup|cleanup)\s*\]$/.test(section)) env[section.slice(1,-1).trim()] = value;
  }
  for (const { action } of env.blocks) if (action.name && action.command) env.actions.push({ ...action, file });
  return env;
}
export const escapeTomlString = s => s.replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('\n','\\n').replaceAll('\r','\\r').replaceAll('\t','\\t');
export function renderActionBlock({ name, icon, command }) {
  const lines = ['[[actions]]', `name = "${escapeTomlString(name)}"`];
  if (icon) lines.push(`icon = "${escapeTomlString(icon)}"`);
  lines.push(command.includes('\n') && !command.includes("'''") && !command.includes('\r') ? `command = '''\n${command}\n'''` : `command = "${escapeTomlString(command)}"`);
  return lines.join('\n');
}
const eol = s => s.includes('\r\n') ? '\r\n' : '\n';
export function addActionToToml(toml, action) {
  const nl = eol(toml);
  return toml + (toml && !toml.endsWith('\n') ? nl : '') + (toml ? nl : '') + renderActionBlock(action).replaceAll('\n', nl) + nl;
}
function editBlock(toml, name, patch) {
  const block = parseEnvironmentToml(toml).blocks.find(b => b.action.name?.toLowerCase() === name.toLowerCase());
  if (!block) return null;
  const lines = toml.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const originalEnd = lines[block.endLine - 1].endsWith('\n');
  const action = { ...block.action };
  for (const [k,v] of Object.entries(patch ?? {})) if (v !== undefined) action[k] = v;
  const nl = eol(toml);
  const replacement = patch ? renderActionBlock(action).replaceAll('\n', nl) + (originalEnd ? nl : '') : '';
  lines.splice(block.startLine - 1, block.endLine - block.startLine + 1, replacement);
  return lines.join('');
}
export const updateActionInToml = (s,n,p) => editBlock(s,n,p);
export const removeActionFromToml = (s,n) => editBlock(s,n,null);
const icons = new Set('run test debug build deploy start stop reset e2e'.split(' '));
function issuesFor(env, file) {
  const issues = env.errors.map(message => ({ level: 'error', message, file }));
  const seen = new Map();
  for (const {action, startLine: line} of env.blocks) {
    const name = action.name?.trim(), key = name?.toLowerCase();
    const issue = (message, level = 'error') => issues.push({level, message, line, file, actionName: name});
    if (!name) { issue('action is missing required field: name'); continue; }
    if (!action.command?.trim()) issue(`action "${name}" is missing required field: command`);
    if (action.icon && !icons.has(action.icon)) issue(`action "${name}" uses unknown icon "${action.icon}"`, 'warning');
    if (seen.has(key)) issue(`duplicate action name "${name}" (first defined on line ${seen.get(key)})`);
    else seen.set(key,line);
  }
  return issues;
}
export const validateEnvironmentToml = (s,file='environment.toml') => issuesFor(parseEnvironmentToml(s,file),file);
function entries(dir) {
  const result = [];
  if (!existsSync(dir)) return result;
  for (const f of readdirSync(dir).filter(f => f.endsWith('.toml')).sort()) {
    const file = join(dir,f);
    try { result.push([file,parseEnvironmentToml(readFileSync(file,'utf8'),file)]); }
    catch (e) { result.push([file,{actions:[],blocks:[],errors:[e.message]}]); }
  }
  return result;
}
export function validateEnvironmentDir(dir) {
  const seen = new Map(), issues = [];
  for (const [file,env] of entries(dir)) {
    issues.push(...issuesFor(env,file));
    for (const { action, startLine: line } of env.blocks) {
      const key = action.name?.toLowerCase();
      if (!key) continue;
      if (seen.has(key) && seen.get(key) !== file) issues.push({level:'warning', message:`duplicate action name "${action.name}" across files (also in ${seen.get(key)})`, file, line, actionName:action.name});
      else seen.set(key,file);
    }
  }
  return issues;
}
export const loadEnvironmentFiles = dir => entries(dir).map(([,env]) => env);
export function collectActions(dir) {
  const seen = new Set();
  return loadEnvironmentFiles(dir).flatMap(env => env.actions).filter(a => {
    const key = a.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}
export function normalizeWorkspacePath(input) {
  if (typeof input !== 'string' || !input.trim() || input.includes('\0')) return null;
  try {
    if (/^\w+:\/\//.test(input)) return resolve(fileURLToPath(input));
    return resolve(input);
  } catch { return null; }
}
export function findEnvironmentsDir(startDir) {
  for (let p = normalizeWorkspacePath(startDir); p; p = dirname(p)) {
    const dir = join(p,'.codex','environments');
    if (statSync(dir,{throwIfNoEntry:false})?.isDirectory()) return dir;
    if (dirname(p) === p) break;
  }
}
export function resolveEnvFile(dir,name,{mustExist=true}={}) {
  if (typeof name !== 'string' || /[\\/\0]/.test(name) || name.includes('..') || !name.endsWith('.toml')) return null;
  const file = resolve(dir,name);
  if (dirname(file) !== resolve(dir)) return null;
  if (lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink()) {
    // Editing follows file symlinks. Do not overwrite outside the environment
    // directory or create an outside file through a dangling link.
    try { if (dirname(realpathSync(file)) !== realpathSync(dir)) return null; }
    catch { return null; }
  }
  return !mustExist || existsSync(file) ? file : null;
}
export function writeEnvironmentFile(file,toml) {
  mkdirSync(dirname(file),{recursive:true}); writeFileSync(file,toml.endsWith('\n') ? toml : toml+'\n');
}
export function discoverWorkspaces(inputs=[]) {
  const workspaces=[], actionsByCwd=new Map(), issuesByCwd=new Map();
  for (const input of inputs) {
    const p=normalizeWorkspacePath(input);
    if (!p || !statSync(p,{throwIfNoEntry:false})?.isDirectory()) continue;
    const dir=realpathSync(p), found=findEnvironmentsDir(dir), cwd=found ? dirname(dirname(found)) : dir;
    if (actionsByCwd.has(cwd)) continue;
    const envDir=found ?? join(cwd,'.codex','environments'), name=basename(cwd);
    const actions=(found ? collectActions(found) : []).map(a=>({...a, id:JSON.stringify([a.file,a.name]), cwd, envDir, icon:a.icon || 'run', workspaceName:name}));
    actionsByCwd.set(cwd,actions); issuesByCwd.set(cwd,found ? validateEnvironmentDir(found) : []);
    workspaces.push({cwd, name, envDir, hasEnvDir:!!found, actionCount:actions.length});
  }
  return {workspaces,actionsByCwd,issuesByCwd};
}

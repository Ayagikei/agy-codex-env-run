import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function getSharedStateDir(env=process.env) {
  return env.AGY_CODEX_ENV_RUN_STATE_DIR || join(env.ANTIGRAVITY_APP_DATA_DIR || join(homedir(),'.gemini','antigravity'),'plugin_state','agy-codex-env-run');
}
export function writeBridgeInfo(info,env) {
  const dir=getSharedStateDir(env), dest=join(dir,'bridge.json'), temp=dest+'.'+randomUUID();
  mkdirSync(dir,{recursive:true,mode:0o700});
  writeFileSync(temp,JSON.stringify({...info,pid:process.pid,host:'127.0.0.1',startedAt:info.startedAt ?? Date.now()}),{mode:0o600,flag:'wx'});
  renameSync(temp,dest);
}
function readInfo(env) {
  try { return JSON.parse(readFileSync(join(getSharedStateDir(env),'bridge.json'),'utf8')); } catch { return null; }
}
export function removeBridgeInfo(expectedPid,env,expectedToken) {
  const info=readInfo(env);
  if (info?.pid===expectedPid && (!expectedToken || info.token===expectedToken)) unlinkSync(join(getSharedStateDir(env),'bridge.json'));
}
async function request(info,path,body,timeout) {
  const url=new URL(path,`http://127.0.0.1:${info.port}`);
  if (url.origin!==`http://127.0.0.1:${info.port}`) throw new Error('Invalid bridge endpoint');
  const res=await fetch(url,{method:body===undefined?'GET':'POST',headers:{'X-Sidecar-Token':info.token,'X-Bridge-Client':'mcp','Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(timeout)});
  const result=await res.json();
  if (!res.ok) throw new Error(result.error || `HTTP ${res.status}`);
  return result;
}
export async function readLiveBridgeInfo(env) {
  const info=readInfo(env);
  if (!info || info.host!=='127.0.0.1' || !Number.isInteger(info.port) || !(info.pid>0) || !info.token) return null;
  try {
    process.kill(info.pid,0);
    const response=await request(info,'/api/health',undefined,400);
    return response.ok && response.pid===info.pid ? info : null;
  } catch { return null; }
}
export async function callSidecarBridge(path,body,env,info=readInfo(env)) {
  if (!info || info.host!=='127.0.0.1' || !Number.isInteger(info.port)) throw new Error('No live sidecar bridge.');
  return request(info,path,body,10000);
}

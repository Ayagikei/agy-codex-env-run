import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderAppHtml } from '../../lib/ui-html.mjs';
import { RunnerManager } from '../../lib/runner-manager.mjs';
import { getSharedStateDir, writeBridgeInfo, removeBridgeInfo } from '../../lib/bridge.mjs';

import { loadSettings, saveSettings, resetSettings, DEFAULT_SETTINGS, detectAvailableTerminals } from '../../lib/settings.mjs';

const { version } = JSON.parse(readFileSync(new URL('../../plugin.json', import.meta.url), 'utf8'));
const shim=`(() => {
 const query = new URLSearchParams(location.search);
 const api = (url, opts={}) => { const headers=new Headers(opts.headers); headers.set('X-Sidecar-Token',query.get('token') || ''); headers.set('Content-Type','application/json'); return fetch(url,{...opts,headers}); };
 let uris=[]; const listeners=new Set();
 addEventListener('message',e=>{ if(e.source===parent && e.data?.type==='workspace-change'){uris=e.data.payload?.workspaceUris || []; for(const fn of listeners) fn([...uris]);} });
 window.sidecar={conversationId:query.get('conversationId'),fetch:api,getWorkspaceUris:async()=>[...uris],onWorkspaceChange:fn=>{listeners.add(fn);return ()=>listeners.delete(fn);},agent:{async sendMessage(message,conversationId=query.get('conversationId')){const res=await api('/_sidecar/send-message',{method:'POST',body:JSON.stringify({message,conversationId})}); if(!res.ok) throw new Error(await res.text()); return res.json();}}};
})();`;
function preload() {
  const bases=[process.env.ANTIGRAVITY_APP_DATA_DIR,join(homedir(),'.gemini','antigravity')];
  for (const base of bases.filter(Boolean)) {
    const path=join(base,'lib/node_modules/sidecar_sdk/preload.js');
    if (existsSync(path)) return readFileSync(path,'utf8');
  }
  return shim;
}
function agentExec(file,args,options) {
  return new Promise((resolve,reject)=>execFile(file,args,options,(err,out)=>err?reject(err):resolve(out)));
}
async function callAgent(method,data,exec) {
  let args=[method];
  switch(method) {
    case 'send-message': if(data.title) args.push('--title',data.title); args.push(data.conversationId,data.message); break;
    case 'new-conversation': args.push('--model',data.model ?? 'flash',data.message); break;
    case 'get-conversation-metadata': args.push(data.conversationId); break;
    default: throw new Error('Unknown agent method');
  }
  if(args.some(x=>typeof x!=='string')) throw new Error('Missing agent argument');
  const exe=process.env.ANTIGRAVITY_AGENTAPI_EXE, env={...process.env};
  if(data.projectId && method!=='get-conversation-metadata') env.ANTIGRAVITY_PROJECT_ID=data.projectId;
  const out=await exec(exe || 'agentapi',exe ? ['agentapi',...args] : args,{env,encoding:'utf8'});
  return typeof out==='string' ? (out.trim()?JSON.parse(out):{}) : out;
}
export async function createRunnerSidecarServer({port=0,token='',stateDir=getSharedStateDir(),runnerManager=new RunnerManager({stateDir}),agentApiExec=agentExec}={}) {
  const bridgeToken=randomBytes(24).toString('hex'), env={AGY_CODEX_ENV_RUN_STATE_DIR:stateDir};
  const bridgeBuf=Buffer.from(bridgeToken);
  const secrets=[token,bridgeToken].filter(Boolean).map(s=>Buffer.from(s));
  const clients=new Set(), convWorkspaceCache=new Map();
  async function resolveConversationWorkspaces(conversationId) {
    if(typeof conversationId!=='string' || !/^[\w-]{6,128}$/.test(conversationId)) return [];
    const cached=convWorkspaceCache.get(conversationId);
    if(cached && cached.expiresAt>Date.now()) return cached.uris;
    try {
      const data=await callAgent('get-conversation-metadata',{conversationId},agentApiExec);
      const meta=data?.response?.conversationMetadata?.metadata || data?.response?.conversation_metadata?.metadata || data?.payload?.conversationMetadata?.metadata || {};
      const uris=Array.isArray(meta.workspaceUris) && meta.workspaceUris.length
        ? meta.workspaceUris.filter(u=>typeof u==='string' && u)
        : Array.isArray(meta.workspaces)
          ? meta.workspaces.map(w=>w?.workspaceFolderAbsoluteUri || w?.gitRootAbsoluteUri).filter(Boolean)
          : [];
      convWorkspaceCache.set(conversationId,{uris,expiresAt:Date.now()+30000});
      return uris;
    } catch { return []; }
  }
  const change=event=>{
    const frame='data: '+JSON.stringify({type:'change',...event,timestamp:Date.now()})+'\n\n';
    for(const client of clients) client.write(frame);
  };
  const server=createServer(async(req,res)=>{
    const json=(status,value)=>{const payload=Buffer.from(JSON.stringify(value));res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':payload.length,'Cache-Control':'no-store'});res.end(payload);};
    let body={}, path;
    try {
      const url=new URL(req.url,'http://127.0.0.1'); path=url.pathname;
      if((req.method==='GET' || req.method==='HEAD') && (path==='/' || path==='/preload.js')) {
        const payload=Buffer.from(path==='/'?renderAppHtml({version,initialSettings:loadSettings(env)}):preload());
        res.writeHead(200,{'Content-Type':path==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Content-Length':payload.length,'Cache-Control':'no-store'});
        return res.end(req.method==='HEAD'?undefined:payload);
      }
      const settingsRoute = path === '/api/settings' || path === '/api/settings/reset';
      const supplied=Buffer.from(req.headers['x-sidecar-token'] || (!settingsRoute && url.searchParams.get('token')) || '');
      const isBridge = supplied.length === bridgeBuf.length && timingSafeEqual(bridgeBuf, supplied);
      if(token && !secrets.some(s=>s.length===supplied.length && timingSafeEqual(s,supplied))) return json(401,{error:'unauthorized'});
      const settingsResponse = settings => json(200, { settings, defaults: DEFAULT_SETTINGS,
        meta: { version, stateDir, settingsFile: join(stateDir, 'settings.json'), terminals: detectAvailableTerminals() } });
      if(req.method==='GET' && path==='/api/settings') return settingsResponse(loadSettings(env));
      if(req.method==='GET' && path==='/api/health') return json(200,{ok:true,pid:process.pid,version});
      if(req.method==='GET' && path==='/api/events') {
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});
        res.write(': connected\n\n'); clients.add(res); res.on('close',()=>clients.delete(res)); return;
      }
      if(req.method!=='POST') return json(404,{error:'Not found'});
      const chunks=[]; for await(const chunk of req) chunks.push(chunk);
      body=JSON.parse(Buffer.concat(chunks).toString() || '{}');
      if(!body || typeof body!=='object' || Array.isArray(body)) throw new Error('Expected JSON object');
      if(path==='/api/settings') return settingsResponse(saveSettings(body, env));
      if(path==='/api/settings/reset') return settingsResponse(resetSettings(env));
      if(path==='/api/sync' && body.conversationId) convWorkspaceCache.delete(body.conversationId);
      let workspaceUris=Array.isArray(body.workspaceUris) && body.workspaceUris.length ? body.workspaceUris : (body.cwd?[body.cwd]:[]);
      if(!workspaceUris.length && body.conversationId && (path==='/api/sync' || path==='/api/status' || path==='/api/run' || path==='/api/open-terminal')) {
        workspaceUris=await resolveConversationWorkspaces(body.conversationId);
      }
      const options={...body,workspaceUris,verifyCommand:true};
      switch(path) {
        case '/api/sync': case '/api/status': return json(200,runnerManager.getState({...options,rescan:path==='/api/sync'}));
        case '/api/run': case '/api/open-terminal': {
          if(!body.id && !(isBridge && req.headers['x-bridge-client']==='mcp' && body.name && body.cwd)) throw new Error('Action id is required.');
          return json(200,path==='/api/run'?runnerManager.startRun(options).state:{ok:true,...await runnerManager.openInTerminal(options)});
        }
        case '/api/stop': return json(200,runnerManager.stopRun(options));
        case '/_sidecar/send-message': case '/_sidecar/new-conversation': case '/_sidecar/get-conversation-metadata': return json(200,await callAgent(path.split('/').pop(),body,agentApiExec));
        default: return json(404,{error:'Not found'});
      }
    } catch(e) {
      let state=null;
      if(path==='/api/run') try {state=runnerManager.getState({...body,workspaceUris:body?.workspaceUris ?? [body?.cwd]});} catch {}
      json(e.message.includes('is already running')?409:400,{error:e.message,state});
    }
  });
  await new Promise((resolve,reject)=>{server.once('error',reject); server.listen(port,'127.0.0.1',resolve);});
  port=server.address().port;
  console.log(`[sidecar] listening on 127.0.0.1:${port}`);
  try { writeBridgeInfo({port,token:bridgeToken},env); } catch(e) {server.close(); throw e;}
  runnerManager.on('change',change);
  const ping=setInterval(()=>{for(const client of clients) client.write(': ping\n\n');},15000).unref();
  let closing;
  async function shutdown() {
    removeBridgeInfo(process.pid,env,bridgeToken); clearInterval(ping); runnerManager.off('change',change);
    for(const client of clients) client.end();
    const closed=new Promise(resolve=>server.close(resolve)); server.closeAllConnections();
    await Promise.all([closed,runnerManager.shutdown()]);
  }
  return {server,port,runnerManager,close:()=>closing ??= shutdown()};
}
if(process.argv[1] && import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href) {
  const app=await createRunnerSidecarServer({port:Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0),token:process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || ''});
  for(const sig of ['SIGINT','SIGTERM']) process.once(sig,app.close);
}

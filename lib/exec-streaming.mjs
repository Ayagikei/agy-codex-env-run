import { spawn } from 'node:child_process';

export function formatDuration(ms) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
const EXIT_STDIO_GRACE_MS = 100;
export function execStreaming(command, cwd, {signal, onUpdate, env, tailLimit = 16384, throttleMs = 250, killGraceMs = 5000} = {}) {
  if (signal?.aborted) return Promise.resolve({output:'',code:1,killed:true});
  return new Promise(resolve => {
    const windows = process.platform === 'win32';
    const child = spawn(windows ? process.env.ComSpec || 'cmd.exe' : 'bash', windows ? ['/d','/s','/c',`"${command}"`] : ['-lc',command], {
      cwd, env:{...process.env,...env}, detached:!windows, windowsHide:true, stdio:['ignore','pipe','pipe'], windowsVerbatimArguments:windows
    });
    const started = Date.now();
    let output='', code=1, killed=false, exited=false, done=false, pendingCR=false, idle, update;
    const publish = () => { update=undefined; onUpdate?.(output,Date.now()-started); };
    function data(text) {
      text = text.replaceAll('\0','');
      if (!text) return;
      if (pendingCR) text='\r'+text;
      pendingCR=text.endsWith('\r');
      if (pendingCR) text=text.slice(0,-1);
      const parts=text.replaceAll('\r\n','\n').split('\r');
      output += parts.shift();
      for (const part of parts) output=output.slice(0,output.lastIndexOf('\n')+1)+part;
      output=tailLimit > 0 ? output.slice(-tailLimit) : '';
      if (onUpdate && !update) update=setTimeout(publish,throttleMs);
      if (exited) armIdle();
    }
    function armIdle() { clearTimeout(idle); idle=setTimeout(finish,EXIT_STDIO_GRACE_MS); }
    function finish() {
      if (done) return;
      done=true; clearTimeout(idle); signal?.removeEventListener('abort',abort);
      child.stdout.destroy(); child.stderr.destroy();
      if (update) { clearTimeout(update); publish(); }
      resolve({output,code:killed ? 1 : code,killed});
    }
    function abort() {
      killed=true;
      if (!child.pid) return;
      if (windows) {
        spawn('taskkill',['/T','/F','/PID',String(child.pid)],{stdio:'ignore',windowsHide:true}).on('error',()=>child.kill());
      } else {
        const kill = sig => { try { process.kill(-child.pid,sig); } catch(e) { if(e.code!=='ESRCH') throw e; } };
        kill('SIGTERM'); setTimeout(()=>kill('SIGKILL'),killGraceMs).unref();
      }
    }
    signal?.addEventListener('abort',abort,{once:true});
    for (const stream of [child.stdout,child.stderr]) stream.setEncoding('utf8').on('data',data);
    child.once('error',e=>{ data(e.message); finish(); });
    child.once('exit',c=>{ code=c ?? 1; exited=true; armIdle(); });
    child.once('close',finish);
  });
}

/* One BGM Studio at a time, and always one that works. When it is opened a second time, the window that is there comes to the
   front. But it can be of no use any more: Resolve was closed and it got stuck while closing with it, or it belongs to a Resolve
   that isn't the one on screen. Then it makes room, or is ended, and the new one opens. Runs in the extension's main process. */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { Worker } = require('worker_threads');

const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms), quiet = (fn, or) => { try { return fn(); } catch (e) { return or; } };

module.exports = function alone(app) {
  const data = app.getPath('userData'), NOTE = path.join(data, 'open.txt'), parent = Number(process.env.BGM_RESOLVE_PARENT) || process.ppid, word = `${process.pid}-${Date.now()}`; // parent: the Resolve that started it
  const lock = () => app.requestSingleInstanceLock({ parent, word });
  /** Is there room? Waits for the other one to leave, or to say that its window is in front. */
  function settle(ms) { for (const end = Date.now() + ms; Date.now() < end; ) { wait(120); if (quiet(() => fs.readFileSync(NOTE, 'utf8')) === word) return 'there'; if (lock()) return 'free'; } return ''; }
  /** The programs that hold on to our memory: those whose helpers use its folder, and, from before this was known, those that run the same file. */
  function stuck() {
    if (process.platform !== 'win32') return [];
    const all = quiet(() => JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8; ConvertTo-Json -Compress @(Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | ForEach-Object { ,@([int]$_.ProcessId, [int]$_.ParentProcessId, [int]((Get-Date) - $_.CreationDate).TotalSeconds, [string]$_.CommandLine) })"], { windowsHide: true, timeout: 20000, encoding: 'utf8' })), []);
    const plain = (s) => String(s).replace(/[\\/]+/g, '/').toLowerCase(), ours = `--user-data-dir="${plain(data)}"`, main = plain(process.argv[1] || '\n'), out = new Set();
    for (const [id, from, age, line] of all) { const l = plain(line); if (l.includes('--type=')) { if (l.includes(ours) || l.includes(ours.replace(/"/g, '') + ' ')) out.add(from); } else if (!process.env.BGM_RESOLVE_DATA && l.includes(main) && age > 20) out.add(id); }
    out.delete(process.pid); return [...out].filter((id) => all.some((p) => p[0] === id)); // (a number that is no such program any more is left alone)
  }
  /** Ends this program for certain, even if it gets stuck: Resolve's module can wait forever for a Resolve that is closing itself. */
  let clock = false; const end = (ms) => { if (clock) return; clock = true; quiet(() => new Worker(`setTimeout(() => process.kill(process.pid, 'SIGKILL'), ${ms})`, { eval: true }).unref()); };
  return {
    end,
    /** true: it may open. false: another one is there and has come to the front. Throws if there is no way. */
    first() {
      if (lock()) return true;
      let r = settle(4000); if (!r) { for (const id of stuck()) quiet(() => execFileSync('taskkill.exe', ['/PID', String(id), '/T', '/F'], { windowsHide: true, timeout: 10000, stdio: 'ignore' })); r = settle(6000); }
      if (!r) throw new Error('Another BGM Studio is still closing and can’t be ended. Close DaVinci Resolve, wait a moment, and start it again. If that doesn’t help, restart the computer.'); return r === 'free';
    },
    /** front(): brings the window to the front and says whether there is one. */
    watch(front) { app.on('second-instance', (e, args, dir, who) => { if (who && who.parent && who.parent !== parent) { end(3000); app.quit(); } else if (front() && who && who.word) quiet(() => fs.writeFileSync(NOTE, who.word)); }); },
  };
};

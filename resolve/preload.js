/* The only things the page can ask the extension for. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const ask = (what) => async (arg) => { const r = await ipcRenderer.invoke('bgm:' + what, arg); if (r && r.error) return { failed: r.error, code: r.code }; return { ok: r && r.value }; };
contextBridge.exposeInMainWorld('bgmResolve', Object.fromEntries(['state', 'save', 'place', 'remove', 'about', 'pick', 'show', 'top'].map((k) => [k, ask(k)])));

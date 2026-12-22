/* Builds the recordings that sound effects are layered with.
     node tools/build_fx.js        (ffmpeg must be on the PATH; downloads are kept in tools/.cache)
   samples/fx.js and fxo.js: drums and orchestra, copied out of the instrument packs unchanged, so that an effect doesn't have to load
   whole instruments. samples/fxr.js: real things, from the CC0 library VCSL and two CC0 recordings on Wikimedia Commons. */
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'samples') + path.sep;
const packs = {}; global.window = { MG: { registerPack: (p) => { packs[p.name] = p; } } }; global.MG = window.MG;
const zones = (name) => { if (!packs[name]) require(dir + name + '.js'); return packs[name].zones; };
// drums and metal: [pack, sound, loudness layer, takes]
const HITS = [['c_perc', 'giant', 0, [1]], ['c_perc', 'giant', 1, [1]], ['c_perc', 'gran', 2, [1, 2]], ['c_perc', 'tom', 1, [1, 2, 3]], ['c_perc', 'gong', 1, [1]], ['c_perc', 'cym', 1, [1]],
  ['c_perc2', 'anvil', 1, [1]], ['c_perc2', 'brake', 1, [1]], ['c_perc2', 'frame', 1, [1, 2]], ['c_perc2', 'whip', 0, [1, 2]], ['c_perc2', 'snr', 2, [1, 2]], ['c_perc2', 'clap', 0, [1, 2, 3]], ['c_perc2', 'wood', 1, [1]], ['c_perc2', 'claves', 0, [1]], ['c_perc2', 'bowcym', 0, [1]],
  ['g_kit', 'kick', 2, [1]], ['g_kit', 'snare', 3, [1, 2, 3]], ['g_kit', 'crash', 1, [1]], ['g_kit', 'tomh', 1, [1]], ['g_kit', 'toml', 1, [1]]];
// notes: [pack, name here, loudness layer, the pitches wanted]
const NOTES = [['c_timp', 'timp', 1, [41.5, 46.5, 52]], ['c_low', 'low', 1, [34, 41, 46, 53]], ['c_stac', 'stac', 1, [41, 46, 53, 58, 65, 70]], ['c_spic', 'spic', 1, [43, 50, 55, 62, 67, 74, 79, 84]], ['c_trem', 'trem', 0, [57, 64, 71, 76]]];
const out = { fx: [], fxo: [] };
for (const [pack, id, l, takes] of HITS) for (const r of takes) { const z = zones(pack).find((x) => x.id === id && x.l === l && x.r === r); if (!z) throw new Error(`${pack} has no ${id} ${l}/${r}`); out.fx.push({ id, r: 1 + out.fx.filter((x) => x.id === id).length, d: z.d }); }
for (const [pack, id, l, notes] of NOTES) for (const n of notes) { const z = zones(pack).filter((x) => x.l === l).reduce((a, b) => (Math.abs(b.n - n) < Math.abs(a.n - n) ? b : a)); out[id === 'timp' ? 'fx' : 'fxo'].push({ id, n: z.n, ls: z.ls, le: z.le, d: z.d }); }

// ---- real things that would sound fake if they were computed: whistles, chimes, a siren, an audience (samples/fxr.js)
const { spawnSync } = require('child_process'), cache = path.join(__dirname, '.cache'), VCSL = 'https://raw.githubusercontent.com/sgossner/VCSL/master/', WM = 'https://upload.wikimedia.org/wikipedia/commons/';
const A = 'Aerophones/Edge-blown Aerophones/', I = 'Idiophones/Struck Idiophones/';
// [name here, file, seconds to skip, seconds to keep]
const REAL = [['whistle', A + 'Ball Whistle/Main_BallWhistle_Long-001.wav', 0, 3], ['whistle', A + 'Ball Whistle/Main_BallWhistle_Short-001.wav', 0, 2], ['train', A + 'Train Whistle, Toy/Main_TrainLow_Double-001.wav', 0, 4], ['train', A + 'Train Whistle, Toy/Main_TrainLow_Sus-001.wav', 0, 4], ['train', A + 'Train Whistle, Toy/Main_TrainLow_Fall-001.wav', 0, 4],
  ['siren', 'Aerophones/Free Aerophones/Siren/Main_SirenWhistle-002.wav', 0, 5], ['siren', 'Aerophones/Free Aerophones/Siren/Main_SirenWhistle-005.wav', 0, 4], ['siren', 'Aerophones/Free Aerophones/Siren/Main_SirenWhistle-010.wav', 0, 6],
  ['flexa', I + 'Flexatone/flexatone1.wav', 0, 3.5], ['flexa', I + 'Flexatone/flexatone_fast.wav', 0, 4], ['flexa', I + 'Flexatone/flexatone2.wav', 0, 3.5], ['slapflexa', I + 'Flexatone/flexatone_slap1.wav', 0, 2],
  ['ratchet', I + 'Ratchet/Ratchet1_Fast_rr1_Mid.wav', 0, 3.5], ['ratchet', I + 'Ratchet/Ratchet2_Fast_rr1_Mid.wav', 0, 3.5], ['crank', I + 'Ratchet/Ratchet1_Crank_rr1_Mid.wav', 0, 1.5], ['crank', I + 'Ratchet/Ratchet2_Crank_v1_rr1_Mid.wav', 0, 1.5],
  ['tree', I + 'Mark Trees/Legacy/windchimes_asc1.wav', 0, 6], ['tree', I + 'Mark Trees/Legacy/windchimes_desc1.wav', 0, 6], ['tree', I + 'Mark Trees/Legacy/windchimes_fastAsc1.wav', 0, 6], ['belltree', I + 'Bell Tree/Stroke/BellTree_Stroke_1_Mid.wav', 0, 3], ['belltree', I + 'Bell Tree/Stroke/BellTree_Stroke_6_Mid.wav', 0, 3.5],
  ['vibra', I + 'Vibraslap/Legacy/vibraslap_rr1.wav', 0, 2.5], ['vibra', I + 'Vibraslap/Legacy/vibraslap_rr2.wav', 0, 2.5], ['sleigh', I + 'Sleigh Bells/sleighbell2_shake1.wav', 0, 5], ['sleighhit', I + 'Sleigh Bells/sleighbell2_hit_loud.wav', 0, 2], ['church', I + 'Tubular Bells 1/chimes_C4_ff_rr2.wav', 0, 6], ['handbell', I + 'Hand Bells, Nepalese/HB_1.wav', 0, 3],
  ['applause', WM + '6/6d/277021_sandermotions_applause-2.wav', 0, 6.3], ['applause', WM + '3/32/Sound_Effects_-_Applause_after_a_concert.ogg', 6, 14]];
async function real() {
  const out = [], had = {};
  for (const [id, file, from, sec] of REAL) {
    const web = file.startsWith('http'), local = web ? path.join(cache, 'commons', file.split('/').pop()) : path.join(cache, 'vcsl', file);
    if (!fs.existsSync(local)) {
      const res = await fetch(web ? file : VCSL + file.split('/').map(encodeURIComponent).join('/'), { headers: { 'User-Agent': 'sample-fetch-script/1.0 (node)' } }); if (!res.ok) throw new Error(res.status + ' ' + file);
      fs.mkdirSync(path.dirname(local), { recursive: true }); fs.writeFileSync(local, Buffer.from(await res.arrayBuffer())); await new Promise((r) => setTimeout(r, 1000));
    }
    const raw = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(from), '-t', String(sec + 1), '-i', local, '-ac', '2', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1e9 }).stdout, x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
    let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
    let at = 0; while (Math.abs(x[at]) < pk * 0.02) at++; at = Math.max(0, (at >> 1) - 200); // starts where the sound does, ends where it has died away, at the latest after `sec`
    let end = Math.min(x.length / 2, at + Math.round(sec * 44100)); while (end > at + 2000 && Math.abs(x[2 * end - 1]) < pk * 0.002 && Math.abs(x[2 * end - 2]) < pk * 0.002) end--;
    const n = end - at, y = new Float32Array(n * 2), fade = Math.min(n >> 2, 13000); for (let i = 0; i < n; i++) for (const c of [0, 1]) y[2 * i + c] = (x[2 * (at + i) + c] / pk) * 0.9 * (n - i < fade ? (n - i) / fade : 1);
    const mp3 = spawnSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', '-joint_stereo', '1', '-f', 'mp3', '-'], { input: Buffer.from(y.buffer), maxBuffer: 1e8 }).stdout;
    had[id] = (had[id] || 0) + 1; out.push({ id, r: had[id], d: mp3.toString('base64') });
  }
  return out;
}

real().then((list) => {
  out.fxr = list;
  for (const name in out) {
    fs.writeFileSync(dir + name + '.js', '/* Generated by tools/build_fx.js. See samples/CREDITS.md for sources & licenses. */\nMG.registerPack(' + JSON.stringify({ name, kind: 'fx', zones: out[name] }) + ');\n');
    console.log(name, out[name].length, 'recordings', Math.round(fs.statSync(dir + name + '.js').size / 1024) + ' kB');
  }
});

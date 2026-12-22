/* Turning finished audio into WAV files. */
(function () {
  'use strict';
  const MG = window.MG;
  MG.STEMS = ['drums', 'bass', 'chords', 'melody', 'extras'];

  /** 16-bit, 44.1 kHz: what every editor and phone can open. */
  function encodeWav(buffer) {
    const n = buffer.length, ch = 2, sr = buffer.sampleRate;
    const ab = new ArrayBuffer(44 + n * ch * 2);
    const dv = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); ws(8, 'WAVE');
    ws(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true);
    ws(36, 'data'); dv.setUint32(40, n * ch * 2, true);
    const out = new Int16Array(ab, 44, n * ch);
    const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0, j = 0; i < n; i++) {
      let l = Math.round(L[i] * 32767 + (rnd() - rnd()));
      let r = Math.round(R[i] * 32767 + (rnd() - rnd()));
      out[j++] = l < -32768 ? -32768 : l > 32767 ? 32767 : l;
      out[j++] = r < -32768 ? -32768 : r > 32767 ? 32767 : r;
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  /** 24-bit, 48 kHz: the format video editors work in. */
  async function encodeStudioWav(buffer) {
    const SR = 48000, n = Math.round((buffer.length * SR) / buffer.sampleRate), src = new AudioBuffer({ numberOfChannels: 2, length: buffer.length, sampleRate: buffer.sampleRate });
    for (let c = 0; c < 2; c++) src.getChannelData(c).set(buffer.getChannelData(c));
    const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, n, SR), node = ctx.createBufferSource();
    node.buffer = src; node.connect(ctx.destination); node.start();
    const out = await ctx.startRendering(), ab = new ArrayBuffer(44 + n * 6), dv = new DataView(ab), u = new Uint8Array(ab, 44);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 6, true); ws(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
    dv.setUint32(24, SR, true); dv.setUint32(28, SR * 6, true); dv.setUint16(32, 6, true); dv.setUint16(34, 24, true); ws(36, 'data'); dv.setUint32(40, n * 6, true);
    const L = out.getChannelData(0), R = out.getChannelData(1);
    for (let i = 0, j = 0; i < n; i++) for (const x of [L[i], R[i]]) { const v = Math.round(Math.max(-1, Math.min(1, x)) * 8388607); u[j++] = v & 255; u[j++] = (v >> 8) & 255; u[j++] = (v >> 16) & 255; }
    return new Blob([ab], { type: 'audio/wav' });
  }

  MG.encodeStudioWav = encodeStudioWav;
  MG.encodeWav = encodeWav;
})();

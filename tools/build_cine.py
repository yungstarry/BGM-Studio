"""
Builds the orchestral sound packs: samples/c_*.js

  python tools/build_cine.py [pack ...]

The packs are stereo, have soft and loud recordings of every note, are leveled by loudness, tuned note by note, and have a seamless loop baked into sustained notes.
Requires: Python 3, numpy, ffmpeg on PATH, internet. Downloads are cached in tools/.cache.
"""
import base64, json, math, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from sources import SR, OUT, tree, fetch, note_to_midi

VS, VC = 'vsco', 'vcsl'


def sus(src, rx, layers, octave=12, length=5.0, loop=(1.7, 4.6), lo=0, hi=127, rate='96k', ch=2):
    return dict(src=src, rx=rx, layers=layers, octave=octave, length=length, loop=loop, lo=lo, hi=hi, rate=rate, ch=ch, notes=None)


def hit(src, rx, layers, octave=12, length=1.0, lo=0, hi=127, rate='96k', ch=2, notes=None):
    return dict(src=src, rx=rx, layers=layers, octave=octave, length=length, loop=None, lo=lo, hi=hi, rate=rate, ch=ch, notes=notes)


N = r'(?P<note>[A-G]#?)(?P<oct>\d)'
PIANO = r'^Chordophones/Zithers/Grand Piano, Steinway B/Sus/JHPiano_Sus_Close_' + N + r'_vl(?P<layer>[234])_rr1\.wav$'

PACKS = {
    'c_piano': hit(VC, PIANO, {'2': 0, '3': 1, '4': 2}, octave=None, rate='112k', notes={'C', 'E', 'G#'}, lo=24, hi=103,
                   length=lambda m: float(np.interp(m, [28, 50, 65, 80, 100], [10, 9, 7.5, 5, 2.5]))),
    'c_vln': sus(VS, r'^Strings/Violin Section/susVib/VlnEns_susVib_' + N + r'_v(?P<layer>[12])\.wav$', {'1': 0, '2': 1}),
    'c_vla': sus(VS, r'^Strings/Viola Section/susvib/ViolaEns_susvib_' + N + r'_v(?P<layer>[12])_1\.wav$', {'1': 0, '2': 1}, hi=77),
    'c_vc': sus(VS, r'^Strings/Cello Section/susvib/susvib_' + N + r'_v(?P<layer>[13])_1\.wav$', {'1': 0, '3': 1}),
    'c_cb': sus(VS, r'^Strings/Solo Contrabass/SusVib/BKCtbss_SusVib_' + N + r'_v(?P<layer>[13])_rr1\.wav$', {'1': 0, '3': 1}, hi=48, rate='80k'),
    'c_trem': sus(VS, r'^Strings/(?:Violin Section/Trem/VlnEns_Trem_(?P<note>[A-G]#?)(?P<oct>\d)_v2|Cello Section/trem/trem_(?P<note2>[A-G]#?)(?P<oct2>\d)_v2_1)\.wav$',
                  {'': 0}, length=4.4, loop=(1.2, 4.0)),
    'c_solovln': sus(VS, r'^Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_' + N + r'_(?P<layer>[pf])\.wav$', {'p': 0, 'f': 1}, octave=None, hi=95),
    'c_horn': sus(VS, r'^Brass/F Horn/sus/MOHorn_sus_' + N + r'_v(?P<layer>[13])_1\.wav$', {'1': 0, '3': 1}, length=4.4, loop=(1.4, 4.0)),
    'c_low': sus(VS, r'^Brass/(?:Tenor Trombone/sus/tenortbn_sus_(?P<note>[A-G]#?)(?P<oct>\d)_v(?P<layer>[13])_1'
                 r'|Tuba/sus/Tuba3_sus_(?P<note2>[A-G]#?)(?P<oct2>[01])_v(?P<layer2>[13])_rr1_Mid)\.wav$', {'1': 0, '3': 1}, length=4.0, loop=(1.2, 3.6)),
    'c_flute': sus(VS, r'^Woodwinds/Flute/susvib/LDFlute_susvib_' + N + r'_v1_1\.wav$', {'': 0}, length=4.6, loop=(1.5, 4.2)),
    'c_oboe': sus(VS, r'^Woodwinds/Oboe/Vib/Oboe_Vib_' + N + r'_v(?P<layer>[13])_Main\.wav$', {'1': 0, '3': 1}, length=4.2, loop=(1.3, 3.8)),
    'c_clar': sus(VS, r'^Woodwinds/Clarinet/susLong/DCClar_susLong_' + N + r'_v(?P<layer>[13])_rr1_sum\.wav$', {'1': 0, '3': 1}, length=4.6, loop=(1.4, 4.2)),
    'c_spic': hit(VS, r'^Strings/(?:Violin Section/Spic/VlnEns_Spic_(?P<note>[A-G]#?)(?P<oct>\d)_v(?P<layer>[12])_rr(?P<rr>[12])'
                  r'|Cello Section/spic/spic_(?P<note2>[A-G]#?)(?P<oct2>\d)_v(?P<layer2>[12])_RR(?P<rr2>[12]))\.wav$', {'1': 0, '2': 1}, length=0.9),
    'c_pizz': hit(VS, r'^Strings/(?:Violin Section/Pizz/VlnEns_Pizz_(?P<note>[A-G]#?)(?P<oct>\d)_v2_rr(?P<rr>[12])'
                  r'|Cello Section/pizzT/pizzT_(?P<note2>[A-G]#?)(?P<oct2>\d)_v2_RR(?P<rr2>[12]))\.wav$', {'': 0}, length=1.3),
    'c_chime': hit(VC, r'^Idiophones/Struck Idiophones/Hand Chimes/sus_' + N + r'_r01_main\.wav$', {'': 0}, octave=None, length=4.0),
    'c_bells': hit(VC, r'^Idiophones/Struck Idiophones/Tubular Bells 1/chimes_' + N + r'_f+_rr\d\.wav$', {'': 0}, octave=None, length=6.0),
    # raw material for the per-track granular textures (mono: the engine spreads the grains in stereo)
    'c_glass': hit(VC, r'^Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/glass\d_' + N + r'_Slow_\d_[Mm]ain\.wav$', {'': 0}, octave=None, length=6.0, ch=1, rate='80k'),
    'c_bowvib': hit(VC, r'^Idiophones/Struck Idiophones/Vibraphone/Bowed/Vibes_bowed_' + N + r'_rr1_Main\.wav$', {'': 0}, octave=None, length=6.0, ch=1, rate='80k'),
    'c_psalt': hit(VC, r'^Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow/BowedPsaltery_' + N + r'_Main_LongBow_rr\d\.wav$', {'': 0}, octave=None, length=4.5, ch=1, rate='80k'),
    # ---- added with engine 3
    'c_tpt': sus(VS, r'^Brass/Trumpet/susvib/Sum_SHTrumpet_susvib_' + N + r'_v(?P<layer>[12])_rr1\.wav$', {'1': 0, '2': 1}, length=4.4, loop=(1.4, 4.0)),
    'c_bsn': sus(VS, r'^Woodwinds/Bassoon/vib/PSBassoon_' + N + r'_v(?P<layer>[12])_1\.wav$', {'1': 0, '2': 1}, length=4.4, loop=(1.4, 4.0)),
    'c_sax': sus(VC, r'^Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato/BrettTenor_Vib_Main_' + N + r'_var\d\.wav$', {'': 0}, octave=None, length=4.4, loop=(1.4, 4.0)),
    'c_harm': sus(VC, r'^Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/Vib/Hohner-Special20_Vib_' + N + r'\.wav$', {'': 0}, octave=None, length=4.4, loop=(1.4, 4.0)),
    'c_organ': sus(VC, r'^Aerophones/Edge-blown Aerophones/Pipe Organ/(?:Quiet|Loud)/(?P<layer>NT5|Rode)_Man3(?:Quiet|Open)_' + N + r'(?:_rr1)?\.wav$', {'NT5': 0, 'Rode': 1},
                   octave=None, lo=30, hi=90, length=4.6, loop=(1.4, 4.2)),
    'c_harp': hit(VC, r'^Chordophones/Composite Chordophones/Concert Harp/KSHarp_' + N + r'_(?P<layer>mf|f)\d\.wav$', {'mf': 0, 'f': 1}, octave=None, lo=33, hi=100,
                  length=lambda m: float(np.interp(m, [36, 60, 84], [5, 3.6, 1.8]))),
    'c_zither': hit(VC, r'^Chordophones/Zithers/Dan Tranh/Normal/' + N + r'_f_1\.wav$', {'': 0}, octave=None, length=3.2),
    'c_hpsi': hit(VC, r'^Chordophones/Zithers/Harpsichord, English/Sustains/Normal/ZuckermannKitHarpsi_Normal_Sus_' + N + r'_rr1\.wav$', {'': 0}, octave=None, length=3.0, notes={'C', 'E', 'F#', 'A#'}),
    'c_vibes': hit(VC, r'^Idiophones/Struck Idiophones/Vibraphone/Soft Mallets/Vibes_soft_' + N + r'_v(?P<layer>[12])_rr\d_Main\.wav$', {'1': 0, '2': 1}, octave=None, length=4.0),
    'c_marimba': hit(VC, r'^Idiophones/Struck Idiophones/Marimba/Marimba_hit_Outrigger_' + N + r'_(?P<layer>soft|loud)_01\.wav$', {'soft': 0, 'loud': 1}, octave=None, length=1.6),
    'c_xylo': hit(VS, r'^Percussion/Xylo/Xylo_Medium_' + N + r'_ff_01_far\.wav$', {'': 0}, octave=None, length=0.9),
    'c_stac': hit(VS, r'^Brass/(?:Tenor Trombone/stac/tenortbn_stac_(?P<note>[A-G]#?)(?P<oct>\d)_v(?P<layer>[24])_rr1'
                  r'|Trumpet/stac/Sum_SHTrumpet_stac_(?P<note2>[A-G]#?)(?P<oct2>\d)_v(?P<layer2>[13])_rr1)\.wav$', {'1': 0, '2': 0, '3': 1, '4': 1}, length=1.0),
}

BD1 = 'Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v%d_rr%d_Sum.wav'
BD2 = 'Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_%s.wav'
CYM = 'Idiophones/Struck Idiophones/Suspended Cymbal 1/susCymb1_%s.wav'
TEN = 'Membranophones/Struck Membranophones/Legacy Toms/tenor_lower/tenor_%s_rr%d.wav'
GIANT = 'VSCO 1 Percussion/drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_%s_1.wav'
GONG = 'VSCO 1 Percussion/varMetal/Gong/gong_hit_%s.wav'
TIMP = 'Percussion/Timpani/Timpani%d_Hit_v%d_rr%d_Sum.wav'
ROLL = 'Percussion/Timpani/Rolls/Timpani%d_Roll_v3_rr1_Sum.wav'
# (id, layer, take, source, path, seconds)
PERC = [('gran', l, r, VC, BD1 % (v, r), 3.5) for l, v in ((0, 3), (1, 5), (2, 7)) for r in (1, 2)]
PERC += [('granroll', 0, 1, VC, BD2 % 'cresc_med', 6), ('granroll', 0, 2, VC, BD2 % 'cresc_short', 6)]
PERC += [('swell2', 0, 1, VC, CYM % 'cresc_2s', 4), ('swell4', 0, 1, VC, CYM % 'cresc_4s', 7), ('swell8', 0, 1, VC, CYM % 'cresc_7.5s', 11)]
PERC += [('cym', 0, 1, VC, CYM % 'hit_mp1', 5), ('cym', 1, 1, VC, CYM % 'hit_f1', 6)]
PERC += [('tom', 0, r, VC, TEN % ('mf', r), 1.6) for r in (1, 2, 3)] + [('tom', 1, r, VC, TEN % ('ff', r), 1.8) for r in (1, 2, 3)]
PERC += [('giant', 0, 1, VS, GIANT % 'mf', 2.5), ('giant', 1, 1, VS, GIANT % 'ff', 2.5)]
PERC += [('gong', 0, 1, VS, GONG % 'p', 7), ('gong', 1, 1, VS, GONG % 'f', 8)]
TIMPANI = [('timp', l, r, VS, TIMP % (d, v, r), 3.0) for d in range(1, 6) for l, v in ((0, 1), (1, 3)) for r in (1, 2)]
# main pitch of each drum (a spectrum peak alone is ambiguous: the fifth above is often louder)
TIMP_NOTE = {1: 41.46, 2: 46.55, 3: 49.28, 4: 52.43, 5: 54.58}
TIMPANI += [('timproll', 0, 1, VS, ROLL % d, 5.0) for d in range(1, 6)]

# second percussion set: metal, wood, hand drums and a marching snare
MEM, IDI = 'Membranophones/Struck Membranophones/', 'Idiophones/Struck Idiophones/'
SNR = 'VSCO 1 Percussion/drums/snare/drum3_marching/snare3_%s.wav'
PERC2 = [('snr', l, r, VS, SNR % n, 1.0) for l, r, n in ((0, 1, 'pp_1'), (0, 2, 'p_1'), (0, 3, 'p_2'), (1, 1, 'mp_1'), (2, 1, 'f_1'), (2, 2, 'f_2'))]
PERC2 += [('anvil', l, 1, VC, IDI + f'Anvil/Anvil_Hit1_v{v}_rr1_Mid.wav', 2.2) for l, v in ((0, 2), (1, 3))]
PERC2 += [('brake', l, 1, VC, IDI + f'Brake Drum/BrakeDrum1_Hammer_v{v}_rr1_Mid.wav', 1.6) for l, v in ((0, 2), (1, 3))]
for sid, a in (('darlo', 1), ('darhi', 3), ('darsl', 5)):
    PERC2 += [(sid, l, r, VC, MEM + f'Darbuka/Darbuka_{a}_hit_vl{l + 1}_rr{r}.wav', 1.2) for l in (0, 1) for r in (1, 2)]
PERC2 += [('frame', l, r, VC, MEM + f'Frame Drum/HDrumL_Hit_v{v}_rr{r}_Sum.wav', 2.0) for l, v in ((0, 2), (1, 3)) for r in (1, 2)]
PERC2 += [('framem', l, r, VC, MEM + f'Frame Drum/HDrumS_HitMuted_v{v}_rr{r}_Sum.wav', 0.9) for l, v in ((0, 2), (1, 3)) for r in (1, 2)]
PERC2 += [('conga', l, r, VC, MEM + f'Conga/Conga_HitN_v{v}_rr{r}_Sum.wav', 1.0) for l, v in ((0, 1), (1, 3)) for r in (1, 2)]
PERC2 += [('quinto', l, r, VC, MEM + f'Conga/Quinto_HitN_v{v}_rr{r}_Sum.wav', 0.9) for l, v in ((0, 1), (1, 3)) for r in (1, 2)]
PERC2 += [('shake', 0, r, VC, IDI + f'Shaker, Small/Mid_ShakerDouble_{d}_rr{q}.wav', 0.5) for r, (d, q) in enumerate((('Down', 1), ('Up', 1), ('Down', 2), ('Up', 2)), 1)]
PERC2 += [('wood', 0, 1, VC, IDI + 'Woodblock/wood_click_mp.wav', 0.6), ('wood', 1, 1, VC, IDI + 'Woodblock/wood_click_f_rr1.wav', 0.6), ('wood', 1, 2, VC, IDI + 'Woodblock/wood_click_f_rr2.wav', 0.6)]
PERC2 += [('wood2', 0, 1, VC, IDI + 'Woodblock/wood_click2_mp.wav', 0.6), ('claves', 0, 1, VC, IDI + 'Claves/Claves1_Hit_v2_rr1_Mid.wav', 0.6)]
PERC2 += [('sleigh', 0, r, VC, IDI + f'Sleigh Bells/Sleighbells_Hit_rr{r}_Mid.wav', 1.0) for r in (1, 2)]
PERC2 += [('tamb', l, 1, VC, IDI + f'Tambourine 1/Tamb1_Hit_v{l + 1}_rr1_Mid.wav', 0.8) for l in (0, 1)]
PERC2 += [('whip', 0, r, VC, IDI + f'Slapstick/slapstick_rr{r}.wav', 0.9) for r in (1, 2)]
PERC2 += [('clap', 0, r, VC, IDI + f'Claps/Clap_rr{r}.wav', 0.7) for r in (1, 2, 3)]
PERC2 += [('ride', 0, 1, VC, CYM % 'hit_stick_pp1', 2.4), ('ride', 1, 1, VC, CYM % 'hit_stick_mp1', 2.8)]
PERC2 += [('bowcym', 0, 1, VC, CYM % 'bow_7', 7), ('bowcym', 0, 2, VC, CYM % 'bow_13', 7)]


def decode2(fn, ch):
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', fn, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32).reshape(-1, ch).astype(np.float64)


def encode(x, rate):
    ch = x.shape[1]
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate,
                           '-joint_stereo', '1', '-f', 'mp3', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def pitch(x, near):
    """Exact pitch close to `near` (MIDI): the harmonic comb with the most energy, tried at +-1.2 semitones and +-1, 2 octaves."""
    m = x.mean(axis=1)
    a = min(int(0.35 * SR), len(m) // 3)
    seg = m[a:a + int(1.5 * SR)]
    if len(seg) < 4000:
        return None
    n = 1 << 18
    sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n))
    f_of = SR / n
    best = None
    for octv in (-24, -12, 0, 12, 24):
        for c in np.arange(-0.9, 0.91, 0.02):
            f = 440 * 2 ** ((near + octv + c - 69) / 12)
            if f < 25 or f > 5000:
                continue
            s = sum(sp[int(round(f * h / f_of))] / h ** 0.5 for h in range(1, 7) if f * h < 15000)
            # an octave-too-low comb would leave its odd harmonics empty
            odd = sum(sp[int(round(f * h / f_of))] for h in (1, 3, 5) if f * h < 15000)
            even = sum(sp[int(round(f * h / f_of))] for h in (2, 4, 6) if f * h < 15000)
            if odd < 0.12 * even:
                continue
            if best is None or s > best[0]:
                best = (s, near + octv + c)
    return best and best[1]


def cut(x, sec, fade, thresh=-44):
    env = np.abs(x).max(axis=1)
    pk = env.max() + 1e-12
    on = np.where(env > pk * 10 ** (thresh / 20))[0]
    x = x[max(0, on[0] - 64):]
    x = x[: int(sec * SR)].copy()
    f = min(len(x) // 3, int(fade * SR))
    x[-f:] *= (np.linspace(1, 0, f) ** 2)[:, None]
    x[:48] *= np.linspace(0, 1, 48)[:, None]
    return x


def level(x, target_db, a, b):
    seg = x[int(a * SR): int(b * SR)]
    rms = math.sqrt(float((seg ** 2).mean())) + 1e-9
    g = min(10 ** (target_db / 20) / rms, 0.97 / (np.abs(x).max() + 1e-9))
    return x * g


def bake_loop(x, a, b):
    """Make x[b] flow into x[a]: the end of the loop is cross-faded with the sound just before its start."""
    A, B = int(a * SR), int(b * SR)
    f = min(int(0.7 * SR), max(256, A - 1200))
    y = x[: B + int(0.12 * SR)].copy()
    # find the start whose phase matches best (matters for solo instruments; ensembles don't care)
    m = x.mean(axis=1)
    ref = m[B - 2048:B]
    best = max(range(-900, 901, 1), key=lambda d: float(np.dot(ref, m[A + d - 2048:A + d])))
    A += best
    # equal level even when the two takes are unrelated: blend between linear and equal-power by their correlation
    p, q = x[B - f:B].mean(axis=1), x[A - f:A].mean(axis=1)
    cor = float(np.clip(np.dot(p, q) / (np.linalg.norm(p) * np.linalg.norm(q) + 1e-9), 0, 1))
    t = np.linspace(0, 1, f)[:, None]
    up, dn = t, 1 - t
    norm = np.sqrt(up ** 2 + dn ** 2 + 2 * cor * up * dn)
    y[B - f:B] = (x[B - f:B] * dn + x[A - f:A] * up) / norm
    tail = len(y) - B
    y[B:] = x[A:A + tail]
    return y, A / SR, B / SR


def build(name, spec):
    rx = re.compile(spec['rx'])
    items = []
    for path in sorted(tree(spec['src'])):
        m = rx.match(path)
        if not m:
            continue
        g = {k: v for k, v in m.groupdict().items() if v is not None}
        note, octv = g.get('note') or g['note2'], g.get('oct') or g['oct2']
        if spec['notes'] and note not in spec['notes']:
            continue
        items.append((note_to_midi(note, octv), spec['layers'].get(g.get('layer') or g.get('layer2') or '', 0), int(g.get('rr') or g.get('rr2') or 1), path))
    # don't download notes that are clearly out of range
    off0 = spec['octave'] if spec['octave'] is not None else 0
    items = [i for i in items if spec['lo'] - 12 <= i[0] + off0 <= spec['hi'] + 12]
    with ThreadPoolExecutor(12) as ex:
        files = list(ex.map(lambda i: fetch(spec['src'], i[3]), items))
    data = [(n, l, r, decode2(f, spec['ch'])) for (n, l, r, _), f in zip(items, files)]
    det = [pitch(cut(x, 4, 0.1), n) for n, _, _, x in data]
    votes = [12 * round((d - n) / 12) for (n, *_), d in zip(data, det) if d]
    vals, cnt = np.unique(votes, return_counts=True)
    vote = int(vals[cnt.argmax()])
    off = spec['octave'] if spec['octave'] is not None else vote
    print(f'  {name}: {len(data)} files, octave {off:+d} (detector says {vote:+d}, {cnt.max()}/{len(votes)})', flush=True)
    zones, devs, seen = [], [], set()
    for (n, l, r, x), d in zip(data, det):
        midi = n + off
        if not spec['lo'] <= midi <= spec['hi'] or (midi, l, r) in seen:
            continue
        seen.add((midi, l, r))
        dev = (d - n) - 12 * round((d - n) / 12) if d else 0
        # tremolo blurs the reading, so only small corrections there; one clarinet note is mislabelled by a semitone
        limit = 0.25 if name == 'c_trem' else 0.95 if name in ('c_clar', 'g_kal') else 0.6
        fine = round(midi + dev, 2) if abs(dev) < limit else midi
        devs.append(dev)
        sec = spec['length'](midi) if callable(spec['length']) else spec['length']
        z = dict(n=fine, l=l, r=r)
        if spec['loop']:
            x = cut(x, 99, 0.05)
            have = len(x) / SR
            a, b = spec['loop']
            if have < b + 0.3:  # shorter recording: shorter loop, staying clear of the player's release
                b = have * 0.82
                a = min(a, b * 0.42)
            x = level(x, -20, a * 0.5, b)
            if b - a > 0.8:
                x, z['ls'], z['le'] = bake_loop(x, a, b)
                z['ls'], z['le'] = round(z['ls'], 5), round(z['le'], 5)
        else:
            x = cut(x, sec, min(1.2, sec * 0.35))
            x = level(x, -18 if sec > 1.5 else -15, 0, min(1.0, sec * 0.6))
        z['x'] = x
        zones.append(z)
    print(f'     tuning spread {np.std(devs) * 100:.0f} cents, worst {max(map(abs, devs)) * 100:.0f}')
    return sorted(zones, key=lambda z: (z['n'], z['l'], z['r'])), spec['rate']


def build_perc(items, tuned=False):
    with ThreadPoolExecutor(12) as ex:
        files = list(ex.map(lambda i: fetch(i[3], i[4]), items))
    zones = []
    for (sid, l, r, _s, path, sec), f in zip(items, files):
        x = cut(decode2(f, 2), sec, min(1.5, sec * 0.35), -40)
        x = x / (np.abs(x).max() + 1e-9) * 0.95
        z = dict(id=sid, l=l, r=r, x=x)
        if tuned:
            drum = int(re.search(r'Timpani(\d)_', path).group(1))
            z['n'] = TIMP_NOTE[drum] if sid == 'timp' else round(timp_pitch(x), 2)
        if 'swell' in sid or 'roll' in sid:
            e = np.convolve((x ** 2).sum(axis=1), np.ones(4410) / 4410, 'same')
            z['pk'] = round(int(e.argmax()) / SR, 3)  # where the swell peaks, so it can land on the beat
        zones.append(z)
    return zones, '96k'


def timp_pitch(x):
    m = x.mean(axis=1)[int(0.12 * SR): int(1.6 * SR)]
    n = 1 << 18
    sp = np.abs(np.fft.rfft(m * np.hanning(len(m)), n))
    fr = np.fft.rfftfreq(n, 1 / SR)
    sp[(fr < 60) | (fr > 240)] = 0
    return 69 + 12 * math.log2(fr[int(sp.argmax())] / 440)


def write(name, zones, rate):
    with ThreadPoolExecutor(8) as ex:
        mp3 = list(ex.map(lambda z: encode(z['x'], rate), zones))
    out = []
    for z, b in zip(zones, mp3):
        e = {k: v for k, v in z.items() if k != 'x'}
        e['d'] = base64.b64encode(b).decode('ascii')
        out.append(e)
    js = '/* Generated by tools/build_cine.py. See samples/CREDITS.md for sources & licenses. */\n'
    js += 'MG.registerPack(' + json.dumps({'name': name, 'kind': 'cine', 'zones': out}, separators=(',', ':')) + ');\n'
    open(os.path.join(OUT, name + '.js'), 'w', newline='\n').write(js)
    print(f'     -> {len(zones)} samples, {len(js) / 1e6:.1f} MB', flush=True)


if __name__ == '__main__':
    only = set(sys.argv[1:])
    for name, spec in PACKS.items():
        if not only or name in only:
            write(name, *build(name, spec))
    if not only or 'c_perc' in only:
        write('c_perc', *build_perc(PERC))
    if not only or 'c_timp' in only:
        write('c_timp', *build_perc(TIMPANI, True))
    if not only or 'c_perc2' in only:
        write('c_perc2', *build_perc(PERC2))

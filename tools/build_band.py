"""
Builds the band instruments and drum kits used by the groove engine (js/band-*.js): samples/g_*.js

  python tools/build_band.py [pack ...]

Same processing as build_cine.py: stereo where the source is, soft and loud recordings, tuned note by note.
"""
import sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import sources
from sources import fetch, tree
from build_cine import N, PACKS as CINE, build, cut, decode2, hit, sus, write

FP = 'FreePats project'
sources.SOURCES.update({
    'fuke': ('freepats/ukulele1', 'main', FP + ': Ukulele', 'CC0 1.0'),
    'feg': ('freepats/electric-guitar-FSBS-clean', 'main', FP + ': Electric guitar, clean', 'CC0 1.0'),
    'fjg': ('freepats/electric-guitar-FSBS-jazz', 'main', FP + ': Electric guitar, jazz', 'CC0 1.0'),
    'fdg': ('freepats/electric-guitar-FSBS-dist1', 'main', FP + ': Electric guitar, distorted', 'CC0 1.0'),
    'fnyl': ('freepats/spanish-classical-guitar', 'main', FP + ': Spanish classical guitar', 'CC0 1.0'),
    'fhang': ('freepats/hang-D-minor', 'main', FP + ': Hang', 'CC0 1.0'),
    'foca': ('freepats/ocarina1', 'main', FP + ': Ocarina', 'CC0 1.0'),
    'facc': ('freepats/button-accordion-HN', 'main', FP + ': Button accordion', 'CC0 1.0'),
    'fperc': ('freepats/world-percussion', 'main', FP + ': World percussion', 'CC0 1.0'),
    'kbass': ('sfzinstruments/karoryfer.black-and-blue-basses', 'main', 'Black and Blue Basses (Karoryfer Samples, D. Smolken)', 'CC0 1.0'),
    'steel': ('sfzinstruments/jlearman.SteelDrum', 'master', 'Steel drum by J. Learman', 'The Unlicense (public domain)'),
})
FL = r'(?P<note>[a-g]b?)(?P<oct>\d)'
FOUR = {'c', 'eb', 'gb', 'a'}
SOFT = {'soft_': 0, '': 1}


def ring(lo, hi, a, b):
    return lambda m: float(np.interp(m, [lo, hi], [a, b]))


PACKS = {
    'g_ebass': hit('kbass', r'^Samples/darkblack/reg/darkblack_' + FL + r'_(?P<layer>mp|f)_rr(?P<rr>[12])\.wav$', {'mp': 0, 'f': 1}, octave=None, length=2.8, lo=22, hi=62, ch=1, rate='80k', notes=FOUR),
    'g_up': hit('vsco', r'^Strings/Solo Contrabass/Pizz/BKCtbss_Pizz_' + N + r'_v(?P<layer>[13])_rr1\.wav$', {'1': 0, '3': 1}, length=2.4, ch=1, rate='80k'),
    'g_ag': hit('emily', r'^notes/' + FL + r'_(?P<layer>mp|f)_rr(?P<rr>[12])\.wav$', {'mp': 0, 'f': 1}, octave=None, length=ring(40, 80, 3.6, 2), rate='80k', notes=FOUR),
    'g_eg': hit('feg', r'^samples/bridge/' + N + r'_s\d_(?P<layer>soft_)?0(?P<rr>[12])\.flac$', SOFT, octave=None, length=ring(36, 85, 4, 2), rate='80k'),
    'g_jg': hit('fjg', r'^samples/bridge/' + N + r'_s\d_(?P<layer>soft_)?0(?P<rr>[1])\.flac$', SOFT, octave=None, length=ring(36, 85, 4, 2), rate='80k'),
    'g_dg': hit('fdg', r'^samples/bridge/' + N + r'_s\d_0(?P<rr>[12])\.flac$', {'': 0}, octave=None, length=3.6, rate='96k'),
    'g_nyl': hit('fnyl', r'^samples/' + N + r'\.flac$', {'': 0}, octave=None, length=ring(36, 85, 3.6, 1.8), rate='80k', notes={'C', 'D#', 'F#', 'A'}),
    'g_uke': hit('fuke', r'^samples/' + N + r'\.flac$', {'': 0}, octave=None, length=1.8, rate='80k'),
    'g_hang': hit('fhang', r'^samples/' + N + r'_0(?P<layer>[14])\.flac$', {'1': 0, '4': 1}, octave=None, length=3.0, rate='80k'),
    'g_steel': hit('steel', r'^flac/jsdb_\d+__' + N + r'_(?P<layer>[13])\.flac$', {'1': 0, '3': 1}, octave=None, length=1.8, rate='80k'),
    'g_oca': sus('foca', r'^samples/' + N + r'(?:_01)?\.flac$', {'': 0}, octave=None, length=3.4, loop=(1.0, 2.8), rate='80k'),
    'g_acc': sus('facc', r'^Button Accordion HN ' + N + r'\.flac$', {'': 0}, octave=None, length=3.4, loop=(1.0, 2.8), rate='80k'),
    'g_rho': hit('rhodes', r'^jRhodes3d-st/A_\d+__' + N + r'_(?P<layer>[124])-ST\.flac$', {'1': 0, '2': 1, '4': 2}, octave=None, lo=33, hi=93, length=ring(36, 90, 4.6, 2), rate='80k'),
    'g_kal': hit('vcsl', r'^Idiophones/Plucked Idiophones/Kalimba, Tanzania/MBira3_pluck_Main_' + N + r'_k\d+_50_100_rr2\.wav$', {'': 0}, octave=None, length=2.2, rate='80k'),
    'g_glock': hit('vcsl', r'^Idiophones/Struck Idiophones/Glockenspiel/glock_medium_' + N + r'_01\.wav$', {'': 0}, octave=None, length=2.4, rate='80k'),
}


def mics(piece, art, vl, rr, mix):
    return [('vd', f'Samples/{m}/{piece}/{m}_{piece}_{art}_vl{vl}' + (f'_rr{rr}' if rr else '') + '.flac', w) for m, w in mix]


def vperc(name):
    out = []
    for mic, sfx, w in (('close', '_Close.wav', 1), ('room', '_Far.wav', 0.35)):
        out += [('vd', p, w) for p in tree('vd') if p.startswith(f'Samples/perc/{mic}/') and p.endswith('/' + name + sfx)][:1]
    return out


def kit(K, S, C, T):
    d = [('kick', l, r, mics('kick', 'snoff', v, r, K), 0.8) for l, v in enumerate((2, 3, 4)) for r in (1, 2, 3)]
    d += [('snare', l, r, mics('snare', 'center', v + r, 0, S), 0.9) for l, v in enumerate((5, 14, 23, 31)) for r in (1, 2, 3)]
    d += [('xstick', l, r, mics('snare', 'crossstick', v + r, 0, S), 0.5) for l, v in enumerate((4, 10)) for r in (1, 2)]
    d += [('hatc', l, r, mics('hh', 'closed', l + 1, r, C), 0.4) for l in range(4) for r in (1, 2, 3)]
    d += [('hato', l, r, mics('hh', 'open', l + 2, r, C), 1.1) for l in (0, 1) for r in (1, 2)]
    d += [('rideb', l, r, mics('ride', 'ride', l + 1, r, C), 2.2) for l in range(3) for r in (1, 2)]
    if T:
        d += [('rimshot', l, r, mics('snare', 'rimshot', v + r, 0, S), 0.9) for l, v in enumerate((4, 9)) for r in (1, 2)]
        d += [('crash', l, r, mics('crash', 'crash', l + 2, r, C), 3.6) for l in (0, 1) for r in (1, 2)]
        d += [('tomh', l, r, mics('htom', 'center', v + r, 0, T), 1.2) for l, v in enumerate((6, 13)) for r in (1, 2)]
        d += [('toml', l, r, mics('ltom', 'center', v + r, 0, T), 1.5) for l, v in enumerate((6, 13)) for r in (1, 2)]
    return d


LO = [('lofi', 1)]
W = 'samples/'
DRUMS = {
    'g_kit': kit([('kickmic', 1), ('oh', 0.3), ('room', 0.18)], [('snaremic', 1), ('oh', 0.6), ('room', 0.25)], [('oh', 1), ('room', 0.25)], [('mid', 1), ('oh', 0.7), ('room', 0.25)]),
    'g_kitlo': kit(LO, LO, LO, None),
    'g_perc': [(i, l, r, vperc(f'{n}_rr{r}'), s) for i, l, n, s, rs in (
        ('cowbell', 0, 'Cowbell1_Normal_v2', 0.6, 2), ('agoh', 0, 'Agogo_High_v2', 0.8, 2), ('agol', 0, 'Agogo_Low_v2', 0.8, 2),
        ('bongh', 0, 'BongoH_Hit1_v2', 0.6, 2), ('bongh', 1, 'BongoH_Hit1_v3', 0.6, 2), ('bongl', 0, 'BongoL_Hit1_v2', 0.7, 2), ('bongl', 1, 'BongoL_Hit1_v3', 0.7, 2),
        ('congh', 0, 'Conga_22_HitN_1_50', 0.8, 2), ('congh', 1, 'Conga_22_HitN_101_127', 0.8, 2), ('congl', 0, 'Tumba_24_HitN_41_70', 0.9, 2), ('congl', 1, 'Tumba_24_HitN_101_127', 0.9, 2),
        ('cabasa', 0, 'Cabasa1_Rub_v2', 0.4, 4), ('shkd', 0, 'LShaker_Shake1D', 0.3, 4), ('shku', 0, 'LShaker_Shake1U', 0.3, 4), ('tambs', 0, 'Tamb1_Shake', 0.5, 4), ('tri', 0, 'Triangle1_Hit_v2', 2.2, 1),
        ('guiro', 0, 'Guiro_Fast', 0.6, 2)) for r in range(1, rs + 1)]
    + [('cajb', 0, r, [('fperc', W + f'CajonFlamenco/{n}.flac', 1)], 0.7) for r, n in enumerate((101, 104, 107), 1)]
    + [('cajs', 0, r, [('fperc', W + f'CajonFlamenco/{n}.flac', 1)], 0.6) for r, n in enumerate((202, 205, 208), 1)],
}


def build_kit(items):
    have = {s: set(tree(s)) for s in {m[0] for i in items for m in i[3]}}
    items = [i for i in items if i[3] and all(p in have[s] for s, p, _ in i[3]) or print('   missing', i[0], i[1], i[2], i[3][:1])]
    with ThreadPoolExecutor(12) as ex:
        list(ex.map(lambda q: fetch(q[0], q[1]), [m for i in items for m in i[3]]))
    zones, top = [], {}
    for sid, l, r, mix, sec in items:
        xs = [decode2(fetch(s, p), 2) * w for s, p, w in mix]
        n = max(map(len, xs))
        x = sum(np.pad(q, ((0, n - len(q)), (0, 0))) for q in xs)
        x = cut(x, sec, min(0.8, sec * 0.4), -38)
        zones.append(dict(id=sid, l=l, r=r, x=x / (np.abs(x).max() + 1e-9) * 0.95))
    return zones, '96k'


if __name__ == '__main__':
    only = set(sys.argv[1:])
    for name, spec in PACKS.items():
        if not only or name in only:
            write(name, *build(name, spec))
    for name, items in DRUMS.items():
        if not only or name in only:
            write(name, *build_kit(items))

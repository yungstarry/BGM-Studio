"""
Where the instrument recordings come from: finds and downloads files from the free sample libraries.
Shared by build_cine.py and build_band.py. Downloads are cached in tools/.cache.
"""
import json, os, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', '.cache')
OUT = os.path.join(ROOT, 'samples')
SR = 44100

SOURCES = {
    'vcsl': ('sgossner/VCSL', 'master', 'Versilian Community Sample Library', 'CC0 1.0'),
    'vsco': ('sgossner/VSCO-2-CE', 'master', 'VSCO 2 Community Edition (Versilian Studios)', 'CC0 1.0'),
    'vd': ('sfzinstruments/virtuosity_drums', 'master', 'Virtuosity Drums (Versilian Studios & Karoryfer Samples)', 'CC0 1.0'),
    'emily': ('sfzinstruments/karoryfer.emilyguitar', 'master', 'Emilyguitar (Karoryfer Samples, D. Smolken)', 'CC0 1.0'),
    'rhodes': ('sfzinstruments/jlearman.jRhodes3d', 'master', 'jRhodes3d by J. Learman (1977 Rhodes Mark I)', 'CC BY (samples); music made with it: CC0'),
}

NOTE_PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def note_to_midi(name, octave):
    name = name.lower()
    pc = NOTE_PC[name[0]]
    for ch in name[1:]:
        pc += 1 if ch == '#' else -1 if ch == 'b' else 0
    return 12 * (int(octave) + 1) + pc


# ------------------------------------------------------------------ download
_trees = {}


def tree(src):
    if src not in _trees:
        repo, branch = SOURCES[src][:2]
        fn = os.path.join(CACHE, src + '_tree.json')
        if not os.path.exists(fn):
            url = f'https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1'
            data = urllib.request.urlopen(url).read()
            open(fn, 'wb').write(data)
        t = json.load(open(fn))
        _trees[src] = [e['path'] for e in t['tree'] if e['type'] == 'blob']
    return _trees[src]


def fetch(src, path):
    repo, branch = SOURCES[src][:2]
    if path not in set(tree(src)):
        stem = path.rsplit('_', 1)[0]
        near = [p for p in tree(src) if p.startswith(stem)][:8]
        raise FileNotFoundError(f'{src}: {path} not found. Similar: {near}')
    local = os.path.join(CACHE, src, path.replace('/', os.sep))
    if not os.path.exists(local):
        os.makedirs(os.path.dirname(local), exist_ok=True)
        url = f'https://raw.githubusercontent.com/{repo}/{branch}/' + urllib.parse.quote(path)
        data = urllib.request.urlopen(url).read()
        if data.startswith(b'version https://git-lfs'):
            url = f'https://media.githubusercontent.com/media/{repo}/{branch}/' + urllib.parse.quote(path)
            data = urllib.request.urlopen(url).read()
        open(local, 'wb').write(data)
    return local

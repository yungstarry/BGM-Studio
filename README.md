# 🎶 BGM Studio: Free Background Music Generator

Generate **original, royalty-free background music** for vlogs, travel videos and YouTube, right in your browser.
No account, no API key, no credits, no limits. Works on laptop and phone, and keeps working offline once loaded.

## Features

- **20 categories:** 10 moods (Launch / Trailer, Upbeat Vlog, Chill / Lo-fi, Adventure / Epic, Cinematic / Emotional, Travel / Summer, Suspense / Tension, Hip-hop Beat, Afrobeats, Corporate / Inspiring) and 10 video types editors get hired for (Talking Head / Podcast, Tech / Product, Real Estate / Luxury, Wedding / Love, Fitness / Sports, Food / Cooking, Fashion / Beauty, Gaming / Esports, Documentary / Nature, Kids / Funny)
- **4–5 styles per category** (e.g. Upbeat Vlog: feel-good pop, tropical house, stomp & clap, funky, indie pop). Each has its own drum groove, bass line, chord rhythm, instruments and tempo. **Regenerate** always switches to a different style, tempo, key and arrangement. Lock a style if you want more of the same
- **Exact length:** 10 s to 5 min, including frame-accurate `mm:ss:frames` entry (24/25/30/50/60 fps; defaults to 30 fps). Save any selected length, including a standard preset, for reuse without replacing earlier saved presets. Lengthening a loaded track offers either a blended extension that preserves most of the existing recording or a full same-seed re-render.
- **Controls:** length, speed (Auto or a fixed BPM), energy, **intro length**, key, scale (major, minor, dorian, mixolydian, lydian, phrygian), ending (natural, big stinger hit, or fade out) and an optional **key change** for the last chorus. Every slider shows its value and has a reset button
- **Variations:** re-roll just the drums, bass, chords or melody, or switch to another style of the same mood. All versions of a track sit side by side, so you can click between them to compare
- **Preview 10s:** hear your changes from the playhead before re-recording the whole track
- **Live instrument mixer:** every track is recorded as 5 stems (drums, bass, chords, melody, extras), each with its own mini waveform. Mute, solo or change any instrument's level *while it plays*: no re-generating, same track
- **Waveform timeline:** colored sections you can click to jump to. Dotted lines mark clean cut points. The waveform follows your mix. Loop the whole track or one section
- **Downloads:** the full track as WAV (your current mix), every stem as its own WAV, or **cut-downs** (0:15, 0:30 and 1:00 versions of the same track for ads and shorts). Pick a folder once and files are saved straight there (Chrome/Edge on desktop). On phones, **Share** sends the file to Files or your editing app
- **Library:** search by name, style, collection or track code. Filter by mood, **collection** (group tracks per client or project), favorites or downloaded. Sort by date, name, length, speed or plays. Click a track to open its player right there
- **Track codes:** a code like `v1-chill-482913-80-6-60-31` recreates the track (style, intro, key change, re-rolled parts and which instruments are on) on any device. Frame-accurate lengths and extension steps are included in the code too

## Is the music really copyright-free?

The music is written on your device by music-theory rules plus randomness: no loops or pieces of anyone else's songs,
and no AI trained on other people's music. The instruments are real recordings of single notes and drum hits taken from
free sample libraries released as **CC0 / public domain** (the Rhodes is CC BY, and its author states music made with it is
free to use). See [samples/CREDITS.md](samples/CREDITS.md) for every source. YouTube's Content ID matches uploads against registered music, and your
tracks aren't registered anywhere, so there is nothing to match.

Two tips:
1. **Don't** register these tracks with a music distributor or Content ID yourself. That's what causes claims on *other* people's videos.
2. Keep each track's code in your notes as a record of how you made it.

## Put it on GitHub and use it anywhere (free)

### 1. Create the repository
1. Go to <https://github.com/new>, name it e.g. `bgm-studio`, keep it **Public**, and click **Create repository**.
2. Upload the files with one of the two options below.

**Option A: drag & drop (no tools needed)**
On the new repo page click **uploading an existing file**, drag in *everything inside this folder*
(`index.html`, `manifest.webmanifest`, `sw.js`, `README.md` and the `css`, `js`, `icons`, `samples` folders; `tools` is optional), then **Commit changes**.

**Option B: git (from this folder)**
```bash
git remote add origin https://github.com/<your-username>/bgm-studio.git
git branch -M main
git push -u origin main
```

### 2. Turn on GitHub Pages
In the repo: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
After about a minute your app is live at:

```
https://<your-username>.github.io/bgm-studio/
```

### 3. Install it on your phone
- **iPhone (Safari):** open the link → Share button → **Add to Home Screen**
- **Android (Chrome):** open the link → ⋮ menu → **Install app** / **Add to Home screen**

It then opens full-screen like a normal app and works offline.

## Running it locally

Open `index.html` directly in a browser, or for full features (offline mode/install) serve the folder:

```bash
python -m http.server 8000
# then open http://localhost:8000
```

## How it works

| File | What it does |
|---|---|
| `js/core.js` | Seeded random numbers (same number → same track) and music theory: scales, chord parsing, voice leading |
| `js/styles.js` | The 9 moods: tempo ranges, keys, chord progressions, instruments |
| `js/composer.js` | Writes the song: structure, drum grooves, bass lines, chord rhythms, motif-based melodies, arpeggios, transitions, ending |
| `js/sampler.js` | Loads the recorded instruments in `samples/` and picks the right recording for each note and velocity |
| `samples/*.js` | The recorded instruments (MP3 inside JavaScript, so they load even when you open `index.html` straight from disk). Each pack loads only when a track needs it |
| `js/samples.js` | Synthesized drums and backup instruments, used for electronic sounds and whenever a recording isn't available |
| `tools/build_samples.py` | Rebuilds `samples/` from the original libraries (needs Python, numpy and ffmpeg). Not needed to use the app |
| `js/player.js` | Plays the 5 stems in sync so instruments can be muted, soloed and leveled live |
| `js/renderer.js` | Records each instrument group as its own stem (in parallel) through recordings, synths, reverb, delay and sidechain "pumping" using the Web Audio API faster than real time, then masters it (loudness match, limiter, fades) and encodes WAV |
| `js/app.js` | The interface, player, downloads, history and favorites |

Each instrument part has its own random stream, which is why muting drums doesn't change the melody.
Track codes start with an engine version (`v1-`). If the generator is changed in future, old codes may sound different,
so keep downloaded WAVs of tracks you've used in videos.

**Browser notes:** works best in Chrome, Edge and Safari (desktop and mobile). Firefox works but renders long tracks more slowly.
Rendering takes a few seconds per minute of music, depending on your device.

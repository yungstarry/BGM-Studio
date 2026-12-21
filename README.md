# 🎶 BGM Studio: Free Background Music Generator

Generate **original, royalty-free background music** for vlogs, travel videos and YouTube, right in your browser.
No account, no API key, no credits, no limits. Works on laptop and phone, and keeps working offline once loaded.

## Features

- **8 moods:** Upbeat Vlog, Chill / Lo-fi, Adventure / Epic, Cinematic / Emotional, Travel / Summer, Suspense / Tension, Hip-hop Beat, Corporate / Inspiring
- **A new track every time:** chord progressions, melodies, drum grooves, instruments and song structure are all composed fresh
- **Exact length:** 10 s to 5 min. The song is arranged (intro → verse → chorus → break → outro) to end naturally on your exact length
- **Speed (BPM) and energy:** energy controls how busy and intense the drums, bass and arrangement get
- **Instrument toggles:** drums, bass, chords, melody, extras. Turning one off leaves everything else identical
- **Track numbers and codes:** every track has a number, plus a code like `v1-chill-482913-80-6-60-31` that recreates the exact track later on any device
- **Preview player** with waveform, section markers, seeking and loop
- **Download WAV** (44.1 kHz, 16-bit stereo), works in Premiere, DaVinci Resolve, CapCut, iMovie, Final Cut and others. On phones, **Share / Save** sends it straight to Files or your editing app
- **Library:** history of everything you've generated, with ★ favorites

## Is the music really copyright-free?

Every sound is synthesized from scratch on your device (piano, guitar, drums and so on are computed from math), and the
music is written by music-theory rules plus randomness. There are no samples, loops or recordings from anyone else,
and no AI trained on other people's songs. YouTube's Content ID matches uploads against registered music, and your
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
(`index.html`, `manifest.webmanifest`, `sw.js`, `README.md` and the `css`, `js`, `icons` folders), then **Commit changes**.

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
| `js/styles.js` | The 8 moods: tempo ranges, keys, chord progressions, instruments |
| `js/composer.js` | Writes the song: structure, drum grooves, bass lines, chord rhythms, motif-based melodies, arpeggios, transitions, ending |
| `js/samples.js` | Synthesizes instruments from scratch: drum kits, piano (additive synthesis), electric piano (FM), guitar / harp / bass (Karplus-Strong plucked strings), marimba, bells |
| `js/renderer.js` | Plays everything through synths, reverb, delay and sidechain "pumping" using the Web Audio API faster than real time, then masters it (loudness match, limiter, fades) and encodes WAV |
| `js/app.js` | The interface, player, downloads, history and favorites |

Each instrument part has its own random stream, which is why muting drums doesn't change the melody.
Track codes start with an engine version (`v1-`). If the generator is changed in future, old codes may sound different,
so keep downloaded WAVs of tracks you've used in videos.

**Browser notes:** works best in Chrome, Edge and Safari (desktop and mobile). Firefox works but renders long tracks more slowly.
Rendering takes a few seconds per minute of music, depending on your device.

/* The moods and video types, and the styles inside each one.
   A style is played by one of two engines: the band engine (a recipe from band-data.js) or the
   orchestral engine (a concept number from cine-compose.js / cine-layers.js). */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});

  // [name, slowest, fastest bpm, recipe or concept, changes to it, genres, moods, extra mood in minor, extra mood in major]
  const S = {
    action: { name: 'Action / Fast-paced', icon: '🔥', color: '#ff4d2e', energy: 9, blurb: 'Full speed from the first second', styles: [
      ['Hybrid action', 126, 148, 9, { cine: 'hybridx' }, 'Action,Chase,Orchestral hybrid', 'Intense,Powerful'],
      ['Breakbeat rush', 128, 142, 'bigbeat', {}, 'Breakbeat,Big beat,Electronic', 'Energetic,Confident'],
      ['Orchestral sprint', 138, 166, 9, { cine: 'sprint' }, 'Action,Chase,Orchestral', 'Energetic,Determined'],
      ['Metal riff', 140, 168, 'metal', {}, 'Metal,Rock', 'Intense,Powerful'],
      ['Drum & bass sprint', 172, 180, 'sprintdnb', {}, 'Drum & bass,Breakbeat,Electronic', 'Energetic,Restless'],
      ['War drums', 116, 140, 9, { cine: 'war' }, 'Battle,Epic,Percussion', 'Menacing,Powerful'],
      ['Cyber chase', 126, 142, 'cyber', {}, 'Cyberpunk,Chase,Electronic', 'Dark,Intense'],
      ['Race against time', 124, 146, 9, { cine: 'race' }, 'Chase,Suspense,Orchestral hybrid', 'Tense,Determined'],
      ['Punk rock', 164, 180, 'punk', {}, 'Punk,Rock', 'Energetic,Restless'],
      ['Drift phonk', 148, 166, 'drift', {}, 'Phonk,Hip-hop,Electronic', 'Dark,Intense'],
      ['Hard techno', 138, 150, 'techno', {}, 'Techno,Rave,Electronic', 'Dark,Energetic'],
      ['Spy heist', 132, 156, 'spy', {}, 'Spy,Crime,Chase', 'Confident,Mischievous'],
      ['Hardstyle rush', 148, 156, 'hardstyle', {}, 'Hardstyle,EDM,Dance', 'Euphoric,Energetic'],
      ['Surf chase', 150, 172, 'surf', {}, 'Surf rock,Rock,Chase', 'Playful,Energetic'],
      ['Drumline hype', 112, 132, 'drumline', {}, 'Drumline,March,Hip-hop', 'Confident,Powerful'],
      ['Outlaw chase', 128, 150, 9, { cine: 'outlaw' }, 'Western,Chase,Action', 'Restless,Heroic']] },
    launch: { name: 'Launch / Trailer', icon: '🚀', color: '#e11d48', energy: 8, blurb: 'Hype build-ups, big drops, hard hits', styles: [
      ['Festival drop', 124, 130, 'edm', {}, 'EDM,Big room,Electronic', 'Energetic,Euphoric'],
      ['Trailer hybrid', 84, 104, 15, {}, 'Trailer,Orchestral hybrid,Epic', 'Epic,Powerful'],
      ['Electro house', 122, 128, 'electro', {}, 'Electro house,Electronic,Dance', 'Energetic,Confident'],
      ['Hype trap', 70, 80, 'trap', { energy: 1, comp: [['ssaw', 'future'], ['splk', 'trop'], ['c_low', 'stab']], drive: 2 }, 'Trap,Hip-hop,Electronic', 'Energetic,Confident'],
      ['Rock anthem', 118, 140, 'rock', { ear: ['swell', 'crowd'] }, 'Rock,Stadium,Alternative', 'Powerful,Determined'],
      ['Future bass reveal', 72, 80, 'future', {}, 'Future bass,Electronic', 'Euphoric,Dreamy'],
      ['Drum & bass rush', 168, 176, 'dnb', { drive: 2 }, 'Drum & bass,Electronic', 'Energetic,Restless'],
      ['Breakbeat opener', 124, 138, 'bigbeat', { comp: [['rave', 'riff'], ['org', 'riff']], lead: ['slead', 'vox', 'dlead', 'tpt'] }, 'Breakbeat,Big beat,Electronic', 'Energetic,Confident'],
      ['Drumline reveal', 104, 124, 'drumline', {}, 'Drumline,March,Hip-hop', 'Confident,Powerful']] },
    upbeat: { name: 'Upbeat Vlog', icon: '🎉', color: '#f472b6', energy: 7, blurb: 'Bright, bouncy & feel-good', styles: [
      ['Feel-good pop', 108, 128, 'pop', {}, 'Pop,Vlog', 'Happy,Hopeful'],
      ['Tropical house', 100, 114, 'trop', {}, 'Tropical house,Dance,Electronic', 'Happy,Relaxed'],
      ['Stomp & clap', 96, 116, 'stomp', {}, 'Folk pop,Stomp & clap,Acoustic', 'Happy,Playful'],
      ['Funky', 98, 114, 'funk', {}, 'Funk,Soul', 'Groovy,Confident'],
      ['Indie pop', 112, 132, 'indie', {}, 'Indie pop,Alternative', 'Hopeful,Happy'],
      ['Nu disco', 112, 122, 'disco', {}, 'Disco,Funk,Dance', 'Groovy,Happy'],
      ['UK garage', 130, 136, 'garage', {}, 'Garage,Dance,Electronic', 'Groovy,Energetic'],
      ['Pop punk', 160, 178, 'punk', { prog: ['pop', 'rock', 'sunny'], comp: [['g_dg', 'down'], ['g_eg', 'pulse']] }, 'Punk,Rock,Pop', 'Happy,Energetic'],
      ['Ska party', 144, 168, 'ska', {}, 'Ska,Reggae', 'Happy,Playful']] },
    chill: { name: 'Chill / Lo-fi', icon: '☕', color: '#a78bfa', energy: 5, blurb: 'Dusty keys, lazy beats, vinyl warmth', styles: [
      ['Lo-fi hip-hop', 70, 86, 'lofi', {}, 'Lo-fi,Hip-hop,Beats', 'Relaxed,Laid back'],
      ['Jazzy lo-fi', 74, 90, 'lofi', { prog: ['jazz', 'lofi', 'jazzmin'], bass: [['g_up', 'walk'], ['g_up', 'lazy']], comp: [['c_piano', 'charl'], ['g_jg', 'charl']], lead: ['tpt', 'sax', 'vibes', 'clar', 'jg'] }, 'Lo-fi,Jazz,Beats', 'Laid back,Sentimental'],
      ['Smooth R&B', 62, 78, 'rnb', {}, 'R&B,Neo soul', 'Romantic,Laid back'],
      ['Ambient chill', 70, 92, 'calm', { comp: [['g_kal', 'arp'], ['g_rho', 'arp'], ['g_hang', 'arp'], ['g_eg', 'pick']] }, 'Ambient,Chillout', 'Dreamy,Peaceful'],
      ['Chillhop guitar', 76, 92, 'chillhop', { comp: [['g_eg', 'pick'], ['g_nyl', 'pick'], ['g_jg', 'lazy']] }, 'Chillhop,Hip-hop,Beats', 'Relaxed,Laid back'],
      ['Bossa nova', 116, 138, 'bossa', {}, 'Bossa nova,Latin,Jazz', 'Relaxed,Elegant'],
      ['Reggae sun', 70, 84, 'reggae', {}, 'Reggae,Dub', 'Laid back,Happy']] },
    epic: { name: 'Adventure / Epic', icon: '⚔️', color: '#f59e0b', energy: 7, blurb: 'Heroic themes, drums & brass', styles: [
      ['Orchestral adventure', 104, 136, 18, { cine: { arcs: ['build', 'twopeaks', 'stairs', 'pulse', 'wave'] } }, 'Adventure,Orchestral,Fantasy', 'Heroic,Energetic'],
      ['Heroic march', 96, 118, 17, { cine: { modes: ['ionian', 'mixolydian', 'dorian'], kit: ['march'] } }, 'March,Orchestral,Epic', 'Powerful,Resolute'],
      ['Hybrid trailer', 80, 100, 15, { cine: { modes: ['aeolian', 'phrygian', 'dorian'] } }, 'Trailer,Orchestral hybrid', 'Epic,Powerful'],
      ['Celtic journey', 92, 116, 3, { cine: 'celtic' }, 'Celtic,Folk,Adventure', 'Hopeful,Wandering'],
      ['Epic crescendo', 68, 96, 4, {}, 'Epic,Orchestral,Build', 'Epic,Powerful'],
      ['Dark battle', 124, 152, 9, { cine: { modes: ['harmonic', 'phrygian', 'aeolian'], L: { choir: { th: 0.55, p: 1, g: 0.6 } } } }, 'Battle,Action,Orchestral hybrid', 'Intense,Menacing'],
      ['Cavalry charge', 126, 150, 17, { cine: 'cavalry' }, 'Adventure,Orchestral,Battle', 'Heroic,Energetic'],
      ['War drums', 112, 136, 9, { cine: 'war' }, 'Battle,Epic,Percussion', 'Menacing,Powerful']] },
    cinematic: { name: 'Cinematic / Emotional', icon: '🎬', color: '#60a5fa', energy: 5, blurb: 'Film scores, from solo piano to full orchestra', cineAll: true, styles: [
      ['Piano & strings', 58, 82, 0], ['Ambient piano', 60, 76, 1], ['Uplifting build', 76, 92, 2], ['Sad guitar', 64, 80, 3], ['Epic crescendo', 68, 96, 4], ['Chamber strings', 60, 84, 5], ['Wonder & awe', 62, 86, 6], ['Dark drama', 58, 80, 7], ['Suspense', 72, 100, 8], ['Action & chase', 126, 152, 9], ['Mystery', 62, 84, 10], ['Crime noir', 66, 96, 11], ['Horror', 50, 72, 12], ['Dark ambient', 50, 66, 13], ['Synth pulse', 84, 116, 14], ['Hybrid trailer', 76, 100, 15], ['Tragedy', 50, 64, 16], ['Main title', 92, 118, 17], ['Adventure', 108, 138, 18], ['Minimalist', 96, 132, 19], ['Western', 80, 112, 20], ['Quirky & playful', 102, 134, 21], ['Space & sci-fi', 64, 92, 22], ['Desert & world', 78, 106, 23], ['Action sprint', 138, 162, 9, { cine: 'sprint' }, 'Action,Chase,Orchestral', 'Energetic,Determined'], ['Race against time', 124, 146, 9, { cine: 'race' }, 'Chase,Suspense,Orchestral hybrid', 'Tense,Determined'], ['Cavalry charge', 126, 150, 17, { cine: 'cavalry' }, 'Adventure,Orchestral,Battle', 'Heroic,Energetic']] },
    travel: { name: 'Travel / Summer', icon: '🌴', color: '#34d399', energy: 7, blurb: 'Sunny guitars, steel drums & tropical groove', styles: [
      ['Tropical', 98, 112, 'trop', { comp: [['g_uke', 'strum'], ['c_marimba', 'trop'], ['g_nyl', 'pick']], lead: ['steel', 'kal', 'flute', 'oca', 'marimba'], pump: 0.25 }, 'Tropical,Pop,Dance', 'Happy,Relaxed'],
      ['Afro summer', 98, 112, 'afro', {}, 'Afro pop,World,Dance', 'Happy,Groovy'],
      ['Road-trip indie', 112, 132, 'indie', { comp: [['g_eg', 'strum'], ['g_ag', 'strum']] }, 'Indie rock,Alternative', 'Hopeful,Free'],
      ['Sunset house', 112, 122, 'deep', { lead: ['sax', 'eg', 'flute', 'vox', 'nyl'], comp2: [['g_eg', 'pick'], ['pad', 'hold']] }, 'Deep house,Dance,Electronic', 'Relaxed,Dreamy'],
      ['Caribbean steel', 96, 108, 'dancehall', { lead: ['steel'], prog: ['pop', 'sunny', 'reggae'], bass: [['g_ebass', 'dem'], ['rbass', 'dem']] }, 'Caribbean,World,Tropical', 'Happy,Playful'],
      ['Campfire folk', 84, 108, 'folk', {}, 'Folk,Acoustic', 'Free,Sentimental'],
      ['Reggaeton', 90, 100, 'reggaeton', {}, 'Reggaeton,Latin,Dance', 'Confident,Groovy'],
      ['Merengue heat', 138, 160, 'merengue', {}, 'Merengue,Latin,Dance', 'Happy,Energetic'],
      ['Open-road country', 108, 126, 'train', {}, 'Country,Folk,Acoustic', 'Free,Happy']] },
    suspense: { name: 'Suspense / Tension', icon: '🕵️', color: '#ef4444', energy: 6, blurb: 'Dark pulses, ticking clocks, slow dread', styles: [
      ['Dark pulse', 80, 108, 14, { cine: { modes: ['aeolian', 'phrygian', 'harmonic'], L: { drone: { p: 1, g: 0.5 } } } }, 'Pulses,Suspense,Electronic', 'Tense,Anxious'],
      ['Investigation', 72, 96, 8, { cine: { accomp: ['pizz', 'vibes', 'piano'], arcs: ['flat', 'stairs', 'wave'] } }, 'Crime,Investigation,Suspense', 'Suspenseful,Curious'],
      ['Chase', 128, 154, 9, {}, 'Chase,Action,Orchestral hybrid', 'Intense,Restless'],
      ['Horror drone', 50, 72, 12, {}, 'Horror,Supernatural', 'Eerie,Menacing'],
      ['Crime noir', 66, 94, 11, {}, 'Noir,Crime,Jazz', 'Mysterious,Laid back'],
      ['Dark ambient', 50, 66, 13, {}, 'Dark ambient,Drone', 'Ominous,Dark'],
      ['Mystery', 62, 84, 10, {}, 'Mystery,Suspense', 'Mysterious,Curious'],
      ['Race against time', 122, 142, 9, { cine: 'race' }, 'Chase,Suspense,Orchestral hybrid', 'Tense,Determined'],
      ['Spy heist', 126, 150, 'spy', {}, 'Spy,Crime,Chase', 'Confident,Mischievous']] },
    hiphop: { name: 'Hip-hop Beat', icon: '🎧', color: '#fb923c', energy: 7, blurb: 'Hard drums, 808 bass, moody keys', styles: [
      ['Modern beat', 72, 90, 'trap', { comp: [['g_rho', 'loop'], ['c_piano', 'loop'], ['g_eg', 'pick'], ['fme', 'loop']], prog: ['min7', 'dark', 'lofimin'] }, 'Hip-hop,Trap', 'Confident,Laid back'],
      ['Boom bap', 84, 96, 'boombap', {}, 'Boom bap,Hip-hop,Old school', 'Confident,Groovy'],
      ['Trap', 66, 78, 'trap', {}, 'Trap,Hip-hop', 'Dark,Confident'],
      ['Jazz rap', 84, 94, 'boombap', { prog: ['jazz', 'jazzmin'], bass: [['g_up', 'walk'], ['g_up', 'lock']], comp: [['c_piano', 'charl'], ['g_jg', 'charl']], lead: ['sax', 'tpt', 'vibes', 'clar'] }, 'Jazz rap,Hip-hop,Jazz', 'Laid back,Groovy'],
      ['UK drill', 70, 73, 'drill', {}, 'Drill,Hip-hop', 'Dark,Menacing'],
      ['Phonk', 126, 138, 'phonk', {}, 'Phonk,Hip-hop,Electronic', 'Intense,Dark'],
      ['West coast', 88, 98, 'boombap', { drum: ['funk', 't8'], prog: ['dorian', 'min7'], bass: [['sbass', 'funk'], ['g_ebass', 'funk']], comp: [['g_eg', 'chop'], ['g_rho', 'loop']], lead: ['slead', 'eg', 'vox'], lofi: 0 }, 'G-funk,Hip-hop,Old school', 'Groovy,Confident'],
      ['Jersey club', 134, 144, 'jersey', {}, 'Jersey club,Hip-hop,Dance', 'Energetic,Playful']] },
    afro: { name: 'Afrobeats', icon: '🌍', color: '#f97316', energy: 7, blurb: 'Log drums, shakers & highlife guitars', styles: [
      ['Afrobeats', 98, 112, 'afro', {}, 'Afrobeats,Dance,World', 'Groovy,Happy'],
      ['Amapiano', 109, 115, 'amap', {}, 'Amapiano,House,World', 'Groovy,Relaxed'],
      ['Highlife guitar', 102, 122, 'highlife', {}, 'Highlife,World', 'Happy,Playful'],
      ['Dancehall', 90, 104, 'dancehall', {}, 'Dancehall,Dance', 'Confident,Groovy'],
      ['Afro soul', 84, 98, 'afro', { prog: ['min7', 'dream'], comp: [['g_rho', 'lazy'], ['g_eg', 'pick']], lead: ['sax', 'vox', 'eg', 'flute'], verse: 'light', bass: [['g_ebass', 'afro'], ['b808', 'afro']] }, 'Afro soul,R&B', 'Romantic,Laid back'],
      ['Afro house', 116, 123, 'deep', { drum: ['afro', 't9'], prog: ['min7', 'dorian', 'phryg'], lead: ['kal', 'flute', 'vox', 'marimba'], comp: [['g_rho', 'stab'], ['c_marimba', 'arp'], ['splk', 'trop']] }, 'Afro house,Dance,Electronic', 'Mysterious,Groovy'],
      ['Soukous', 126, 146, 'soukous', {}, 'Soukous,Highlife,World', 'Happy,Energetic']] },
    corporate: { name: 'Corporate / Inspiring', icon: '💼', color: '#38bdf8', energy: 6, blurb: 'Clean, positive, motivational', styles: [
      ['Inspiring piano', 98, 122, 'corp', { comp: [['c_piano', 'pulse'], ['c_piano', 'push']] }, 'Corporate,Inspirational', 'Hopeful,Determined'],
      ['Clean tech', 100, 118, 'techy', {}, 'Technology,Corporate,Electronic', 'Curious,Hopeful'],
      ['Happy acoustic', 100, 118, 'stomp', { comp: [['g_uke', 'strum'], ['g_ag', 'strum']], sw: [16, 0.5] }, 'Acoustic,Folk pop', 'Happy,Hopeful'],
      ['Motivational build', 108, 126, 'corp', { drum: ['indie', 'ac'], comp: [['g_eg', 'mute'], ['c_piano', 'pulse']], comp2: [['c_vln', 'hold']], arcs: ['build', 'stairs'], lead: ['vln', 'piano', 'eg', 'horn'] }, 'Inspirational,Build,Pop rock', 'Determined,Uplifting'],
      ['Uplifting strings', 76, 96, 2, {}, 'Orchestral,Inspirational,Build', 'Uplifting,Hopeful'],
      ['Light & friendly', 104, 122, 'pop', { comp: [['c_marimba', 'trop'], ['g_eg', 'mute'], ['g_uke', 'strum']], lead: ['glock', 'oca', 'kal'], pump: 0 }, 'Pop,Corporate', 'Happy,Playful']] },
    talking: { name: 'Talking Head / Podcast', icon: '🎙️', color: '#2dd4bf', group: 'video', energy: 4, blurb: 'Low-key beds that sit under a voice', styles: [
      ['Soft keys bed', 84, 102, 'bed', {}, 'Background,Chillout', 'Relaxed,Neutral'],
      ['Lo-fi bed', 72, 88, 'lofi', { dens: 0.28, arcs: ['flat'], mix: { melody: -3 } }, 'Lo-fi,Background,Beats', 'Laid back,Neutral'],
      ['Light corporate', 96, 114, 'corp', { dens: 0.3, arcs: ['flat', 'stairs'], mix: { melody: -2.5, drums: -2 } }, 'Corporate,Background', 'Hopeful,Neutral'],
      ['Ambient pad', 60, 84, 'calm', { dens: 0.22, arcs: ['flat'], drum: ['none', 'ac'] }, 'Ambient,Background', 'Peaceful,Neutral'],
      ['Lounge jazz', 96, 126, 'lounge', { dens: 0.35 }, 'Lounge,Jazz', 'Elegant,Laid back'],
      ['Acoustic bed', 84, 104, 'folk', { dens: 0.28, arcs: ['flat'], comp: [['g_ag', 'pick'], ['g_nyl', 'pick']], drum: ['soft', 'ac'] }, 'Acoustic,Background', 'Relaxed,Sentimental']] },
    tech: { name: 'Tech / Product', icon: '📱', color: '#06b6d4', group: 'video', energy: 6, blurb: 'Clean, modern, app & gadget vibes', styles: [
      ['Minimal tech', 104, 120, 'techy', {}, 'Technology,Electronic,Minimalism', 'Curious,Neutral'],
      ['Future bass', 70, 80, 'future', {}, 'Future bass,Electronic', 'Euphoric,Hopeful'],
      ['Product reveal house', 118, 125, 'house', { comp: [['splk', 'stab'], ['org', 'stab']], lead: ['pluck', 'vox', 'bell'] }, 'House,Electronic,Dance', 'Confident,Energetic'],
      ['Clean corporate', 100, 116, 'corp', { comp: [['g_eg', 'mute'], ['c_piano', 'pulse'], ['splk', 'arp']] }, 'Corporate,Technology', 'Hopeful,Determined'],
      ['Synthwave', 84, 112, 'synthwave', {}, 'Synthwave,80s,Electronic', 'Nostalgic,Confident'],
      ['Future interface', 84, 116, 14, { cine: { modes: ['lydian', 'dorian', 'ionian'] } }, 'Pulses,Technology,Electronic', 'Curious,Determined']] },
    realestate: { name: 'Real Estate / Luxury', icon: '🏡', color: '#d4a373', group: 'video', energy: 6, blurb: 'Elegant, airy, expensive-feeling', styles: [
      ['Luxury deep house', 112, 122, 'deep', {}, 'Deep house,Lounge', 'Elegant,Relaxed'],
      ['Elegant piano', 72, 92, 'ballad', { prog: ['dream', 'lydian'], lead: ['piano', 'vibes', 'vc'], comp: [['c_piano', 'ball'], ['g_rho', 'arp']] }, 'Piano,Contemporary', 'Elegant,Dreamy'],
      ['Modern chill pop', 94, 110, 'pop', { drum: ['slowjam', 't8'], prog: ['dream', 'future'], comp: [['g_eg', 'pick'], ['splk', 'trop'], ['g_rho', 'lazy']], lead: ['vox', 'kal', 'eg'] }, 'Chill pop,Electronic', 'Relaxed,Hopeful'],
      ['Golden hour', 96, 112, 'bossa', { drum: ['folk', 'ac'], comp: [['g_nyl', 'pick'], ['g_nyl', 'bossa']] }, 'Acoustic,Latin,Lounge', 'Relaxed,Romantic'],
      ['Lounge jazz', 92, 120, 'lounge', {}, 'Lounge,Jazz', 'Elegant,Romantic'],
      ['Penthouse strings', 62, 84, 6, { cine: { perc: 0 } }, 'Orchestral,Beautiful', 'Elegant,Dreamy']] },
    wedding: { name: 'Wedding / Love', icon: '💍', color: '#f9a8d4', group: 'video', energy: 4, blurb: 'Romantic piano, strings & guitar', styles: [
      ['Romantic piano & strings', 60, 80, 0, { cine: { modes: ['ionian', 'ionian', 'lydian'], cym: 0 } }, 'Piano,Orchestral,Romance', 'Romantic,Sentimental'],
      ['Acoustic love song', 72, 94, 'ballad', { drum: ['folk', 'ac'], comp: [['g_ag', 'pick'], ['g_ag', 'strum'], ['g_nyl', 'pick']], lead: ['piano', 'solo', 'flute', 'eg'] }, 'Acoustic,Folk,Romance', 'Romantic,Hopeful'],
      ['Highlight film', 80, 98, 2, { cine: { modes: ['ionian', 'mixolydian', 'lydian'] } }, 'Orchestral,Build,Inspirational', 'Uplifting,Romantic'],
      ['First dance', 88, 112, 'lounge', { comp: [['c_piano', 'charl'], ['g_jg', 'charl']], lead: ['sax', 'piano', 'solo', 'vibes'] }, 'Jazz,Romance', 'Romantic,Elegant'],
      ['Garden ceremony', 60, 84, 5, { cine: { modes: ['ionian', 'mixolydian'] } }, 'Classical,Chamber', 'Elegant,Romantic'],
      ['Party after dark', 112, 122, 'disco', {}, 'Disco,Dance,Funk', 'Happy,Groovy']] },
    fitness: { name: 'Fitness / Sports', icon: '💪', color: '#84cc16', group: 'video', energy: 9, blurb: 'Pumping workouts, sport highlights', styles: [
      ['Workout EDM', 124, 132, 'edm', { drive: 2 }, 'EDM,Dance,Electronic', 'Energetic,Determined'],
      ['Gym trap', 70, 80, 'trap', { drive: 2, lead: ['vox', 'bell', 'slead'], comp: [['c_low', 'stab'], ['sigp', 'loop'], ['ssaw', 'future']] }, 'Trap,Hip-hop', 'Intense,Confident'],
      ['Stadium stomp', 112, 130, 'rock', { drum: ['stomp', 'ac'], ear: ['swell'] }, 'Stadium,Rock', 'Powerful,Determined'],
      ['Drum & bass', 168, 176, 'dnb', {}, 'Drum & bass,Electronic', 'Energetic,Restless'],
      ['Hard rock', 132, 160, 'rock', { prog: ['rockmin'], drive: 3 }, 'Rock,Metal', 'Intense,Powerful'],
      ['Phonk run', 128, 140, 'phonk', {}, 'Phonk,Electronic', 'Intense,Dark'],
      ['Hardstyle sprint', 148, 156, 'hardstyle', {}, 'Hardstyle,EDM,Dance', 'Euphoric,Energetic'],
      ['Hard techno', 136, 148, 'techno', {}, 'Techno,Rave,Electronic', 'Dark,Energetic']] },
    food: { name: 'Food / Cooking', icon: '🍳', color: '#facc15', group: 'video', energy: 6, blurb: 'Playful, tasty grooves', styles: [
      ['Jazzy kitchen', 116, 144, 'swing', {}, 'Swing,Jazz', 'Playful,Happy'],
      ['Funky', 96, 112, 'funk', { lead: ['org', 'tpt', 'sax'] }, 'Funk,Soul', 'Groovy,Playful'],
      ['Happy acoustic', 104, 120, 'stomp', {}, 'Acoustic,Folk pop', 'Happy,Playful'],
      ['Latin groove', 92, 108, 'latin', {}, 'Salsa,Latin,World', 'Groovy,Energetic'],
      ['Paris café', 104, 132, 'cafe', {}, 'French,Jazz,World', 'Romantic,Playful'],
      ['Bossa brunch', 118, 136, 'bossa', {}, 'Bossa nova,Latin,Jazz', 'Relaxed,Happy'],
      ['Kitchen rush', 156, 178, 'swing', { comp: [['g_jg', 'four'], ['g_ag', 'four']], lead: ['clar', 'solo', 'acc', 'xylo'], starts: ['cold', 'hook', 'riff'] }, 'Swing,Jazz,Comedy', 'Playful,Energetic']] },
    fashion: { name: 'Fashion / Beauty', icon: '👗', color: '#d946ef', group: 'video', energy: 7, blurb: 'Chic house & runway grooves', styles: [
      ['Runway house', 120, 126, 'house', {}, 'House,Dance,Fashion', 'Confident,Elegant'],
      ['Glam pop', 108, 124, 'pop', { drum: ['disco', 't9'], bass: [['sbass', 'oct'], ['g_ebass', 'oct']], comp: [['ssaw', 'hold'], ['splk', 'trop']], lead: ['slead', 'vox', 'ssl'], pump: 0.35 }, 'Pop,Dance', 'Confident,Happy'],
      ['Moody R&B', 62, 76, 'rnb', { prog: ['min7'], lead: ['vox', 'eg', 'sax'] }, 'R&B,Neo soul', 'Romantic,Mysterious'],
      ['Minimal runway', 118, 126, 'techy', { prog: ['phryg', 'dorian', 'dark'], bass: [['sbass', 'pulse'], ['reese', 'long']], lead: ['vox', 'bell', 'piano'], drive: 1, pump: 0.35 }, 'Minimal techno,Fashion,Electronic', 'Mysterious,Confident'],
      ['Nu disco', 114, 122, 'disco', {}, 'Disco,Dance,Funk', 'Groovy,Confident'],
      ['Garage chic', 130, 136, 'garage', {}, 'Garage,Dance', 'Confident,Groovy'],
      ['Rave runway', 134, 146, 'techno', { prog: ['dorian', 'min7', 'phryg'], comp: [['splk', 'stab'], ['rave', 'stab']], lead: ['vox', 'bell', 'pluck'] }, 'Techno,Fashion,Electronic', 'Confident,Mysterious']] },
    gaming: { name: 'Gaming / Esports', icon: '🎮', color: '#8b5cf6', group: 'video', energy: 8, blurb: 'High-energy electronic for gameplay', styles: [
      ['Arcade electro', 128, 146, 'electro', {}, 'Electro,Electronic', 'Energetic,Playful'],
      ['Drum & bass', 168, 176, 'dnb', { lead: ['pluck', 'slead', 'ssl'] }, 'Drum & bass,Electronic', 'Energetic,Restless'],
      ['Dark trap', 66, 78, 'trap', { prog: ['phryg', 'dark'], lead: ['bell', 'vox', 'glock'] }, 'Trap,Electronic', 'Dark,Menacing'],
      ['Boss battle', 128, 156, 9, { cine: { modes: ['harmonic', 'phrygian'], L: { choir: { th: 0.5, p: 1, g: 0.65 } } } }, 'Battle,Action,Orchestral hybrid', 'Intense,Menacing'],
      ['8-bit adventure', 120, 148, 'chip', {}, 'Chiptune,8-bit,Electronic', 'Playful,Happy'],
      ['Synthwave drive', 96, 118, 'synthwave', { drive: 2 }, 'Synthwave,80s,Electronic', 'Nostalgic,Energetic'],
      ['Speedrun', 156, 178, 'chip', { kind: 'rush' }, 'Chiptune,8-bit,Electronic', 'Energetic,Playful'],
      ['Cyber arena', 126, 144, 'cyber', {}, 'Cyberpunk,Electronic,Battle', 'Dark,Intense'],
      ['Final boss metal', 136, 164, 'metal', { lead: ['dlead', 'dg', 'slead'] }, 'Metal,Battle,Rock', 'Intense,Menacing']] },
    docu: { name: 'Documentary / Nature', icon: '🌿', color: '#4ade80', group: 'video', energy: 5, blurb: 'Curious, spacious, thoughtful', styles: [
      ['Curious marimba', 96, 124, 19, { cine: { accomp: ['marimba', 'vibes', 'pizz'] } }, 'Minimalism,Documentary', 'Curious,Thoughtful'],
      ['Ambient piano', 60, 78, 1, {}, 'Ambient,Piano', 'Peaceful,Thoughtful'],
      ['Wonder (orchestral)', 66, 90, 6, {}, 'Orchestral,Beautiful,Nature', 'Dreamy,Hopeful'],
      ['Investigative pulse', 92, 116, 14, { cine: { modes: ['aeolian', 'dorian'] } }, 'Pulses,Documentary', 'Curious,Determined'],
      ['Hang drum journey', 80, 104, 'calm', { drum: ['folk', 'ac'], comp: [['g_hang', 'arp']], lead: ['flute', 'oca', 'vc', 'solo'], prog: ['dorian', 'min7', 'dream'] }, 'World,Ambient,Nature', 'Peaceful,Mysterious'],
      ['Desert & world', 78, 106, 23, {}, 'World,Documentary', 'Mysterious,Wandering'],
      ['Earthy folk', 80, 104, 'folk', { lead: ['solo', 'harm', 'flute'] }, 'Folk,Acoustic,Nature', 'Free,Hopeful']] },
    kids: { name: 'Kids / Funny', icon: '🧸', color: '#fb923c', group: 'video', energy: 7, blurb: 'Bouncy, silly & playful', styles: [
      ['Bouncy marimba', 110, 132, 'kids', { comp: [['c_marimba', 'off'], ['c_pizz', 'off']] }, 'Children’s,Comedy', 'Playful,Happy'],
      ['Silly swing', 120, 148, 'swing', { prog: ['kids', 'jazz'], lead: ['clar', 'bsn', 'xylo', 'tpt'], bass: [['g_up', 'oom'], ['g_up', 'walk']] }, 'Comedy,Swing', 'Quirky,Playful'],
      ['Happy ukulele', 108, 128, 'kids', { drum: ['stomp', 'ac'], comp: [['g_uke', 'strum']], lead: ['oca', 'glock', 'kal'] }, 'Children’s,Acoustic', 'Happy,Playful'],
      ['Toy box', 96, 116, 'kids', { drum: ['toy', 'ac'], comp: [['g_glock', 'arp'], ['c_pizz', 'arp'], ['sigp', 'arp']], lead: ['glock', 'xylo', 'oca'] }, 'Children’s,Lullaby', 'Playful,Dreamy'],
      ['Sneaky tiptoe', 100, 130, 21, {}, 'Comedy,Quirky', 'Quirky,Mischievous'],
      ['8-bit fun', 118, 140, 'chip', {}, 'Chiptune,8-bit', 'Playful,Energetic'],
      ['Runaway circus', 138, 166, 21, { cine: 'circus' }, 'Comedy,Circus,Children’s', 'Mischievous,Playful']] },
    podcast: { name: 'Podcast trailer', icon: '🎬', color: '#e0372b', group: 'video', energy: 7, blurb: 'Tension, dead stops & big drops', words: 'podtease captivating gripping', styles: [
      ['Cold open', 88, 108, 8, { cine: 'coldopen' }, 'Trailer,Suspense,Orchestral hybrid', 'Tense,Dramatic'],
      ['Shocking truth', 72, 92, 15, { cine: 'shock' }, 'Trailer,Drama,Suspense', 'Ominous,Dark'],
      ['Raw confession', 66, 84, 0, { cine: 'confess', energy: -1 }, 'Emotional,Drama,Trailer', 'Sentimental,Sad'],
      ['Against the clock', 118, 138, 9, { cine: 'deadline', energy: 1 }, 'Trailer,Chase,Suspense', 'Tense,Determined'],
      ['Built from nothing', 100, 122, 2, { cine: 'founder' }, 'Inspirational,Build,Trailer', 'Determined,Uplifting'],
      ['Money & power', 70, 86, 'trap', { kind: 'tease', prog: ['dark', 'phryg', 'min7'], comp: [['c_piano', 'loop'], ['c_piano', 'loop'], ['c_vla', 'hold'], ['g_nyl', 'pick']], comp2: [['c_vla', 'hold'], ['c_stac', 'stab'], ['choir', 'hold']], lead: ['vln', 'bell', 'tpt', 'vox', 'flute'], ans: ['bell', 'vox'], ear: ['swell', 'tex'], brk: ['stop', 'fill'], mix: { chords: 5, bass: -0.5 }, stinger: true }, 'Trailer,Hip-hop,Trap', 'Confident,Dark'],
      ['Mind-blowing idea', 104, 124, 19, { cine: 'insight', energy: -1 }, 'Curious,Technology,Trailer', 'Curious,Mysterious'],
      ['Case file', 70, 90, 11, { cine: 'casefile', energy: -1 }, 'Crime,Investigation,Suspense', 'Suspenseful,Mysterious'],
      ['Red flags', 96, 116, 14, { cine: 'redflag' }, 'Pulses,Electronic,Suspense', 'Anxious,Restless'],
      ['The big question', 60, 78, 1, { cine: 'question', energy: -3 }, 'Ambient,Drama,Documentary', 'Thoughtful,Mysterious'],
      ['Point of no return', 122, 144, 15, { cine: 'noreturn', energy: 2 }, 'Trailer,Epic,Orchestral hybrid', 'Intense,Powerful'],
      ['Show theme', 86, 100, 'boombap', { kind: 'groove', shapes: ['front', 'strike', 'stops', 'verse'], starts: ['hit', 'cold', 'cold', 'riff', 'beat'], sw: [16, 0.53], drum: ['boom', 'ac'], prog: ['dorian', 'dark', 'min7'], bass: [['g_ebass', 'lock'], ['rbass', 'lock'], ['b808', 'lock']], comp: [['c_piano', 'loop'], ['g_eg', 'pick'], ['g_rho', 'loop']], comp2: [['c_stac', 'stab'], ['c_vln', 'hold'], ['org', 'hold']], lead: ['tpt', 'vln', 'eg', 'vox', 'piano'], ans: ['tpt', 'bell'], lofi: 0, drive: 1.5, wet: 0.6, ear: ['swell', 'spark'], brk: ['stop', 'fill'], stinger: true }, 'Hip-hop,Opener,Boom bap', 'Confident,Cool']] },
  };

  MG.STYLES = {};
  for (const [k, s] of Object.entries(S)) {
    const mid = ([, lo, hi]) => Math.round((lo + hi) / 2), first = s.styles[0];
    MG.STYLES[k] = {
      name: s.name, icon: s.icon, color: s.color, group: s.group || 'mood', energy: s.energy, blurb: s.blurb, words: s.words || '', tail: 3.6,
      fname: first[0], bpm: [first[1], first[2]], def: mid(first),
      flavors: s.styles.map((f) => {
        const o = Object.assign({}, f[4]), cine = typeof f[3] === 'number', e = o.energy ? { energy: Math.min(10, s.energy + o.energy) } : {};
        const list = (x) => (x ? x.split(',') : null);
        delete o.energy;
        return Object.assign({
          fname: f[0], bpm: [f[1], f[2]], def: mid(f), genres: list(f[5]), moods: list(f[6]),
          engine: cine ? 3 : 4, concept: cine ? f[3] : null, change: cine ? o.cine || null : null, tail: cine ? 4.2 : 2.6,
          band: cine ? null : MG.BAND ? MG.BAND.recipe(f[3], o) : null,
        }, e);
      }),
    };
  }

  MG.STYLE_ORDER = ['action', 'launch', 'upbeat', 'chill', 'epic', 'cinematic', 'travel', 'suspense', 'hiphop', 'afro', 'corporate',
    'talking', 'tech', 'realestate', 'wedding', 'fitness', 'food', 'fashion', 'gaming', 'docu', 'kids', 'podcast'];

  /** The mood with one of its styles applied. */
  MG.flavored = function (style, i) {
    const st = MG.STYLES[style], n = st.flavors.length;
    i = Number.isInteger(i) ? ((i % n) + n) % n : 0;
    return Object.assign({}, st, st.flavors[i], { flavorIndex: i });
  };
  /** 3 = orchestral engine, 4 = band engine. */
  MG.engineFor = (style, flavor) => MG.flavored(style, flavor).engine;

  MG.NAME_WORDS = {
    action: [['Redline', 'Breakneck', 'Rogue', 'Burning', 'Rapid', 'Final', 'Live', 'Overdrive', 'Razor', 'Runaway', 'Critical', 'Reckless'], ['Pursuit', 'Throttle', 'Getaway', 'Velocity', 'Impact', 'Escape', 'Breakout', 'Ambush', 'Showdown', 'Collision', 'Takedown', 'Ignition']],
    epic: [['Rising', 'Endless', 'Northern', 'Distant', 'Brave', 'Iron', 'Wild', 'Last'], ['Summit', 'Horizon', 'Frontier', 'Odyssey', 'Kingdom', 'Ascent', 'Voyage', 'Skies']],
    chill: [['Rainy', 'Sleepy', 'Late Night', 'Cozy', 'Soft', 'Hazy', 'Quiet', 'Lazy'], ['Window', 'Tapes', 'Afternoon', 'Coffee', 'Notebook', 'Clouds', 'Sunday', 'Streetlights']],
    upbeat: [['Sunny', 'Happy', 'Bright', 'Bouncy', 'Golden', 'Good', 'Fresh', 'Sweet'], ['Morning', 'Vibes', 'Day Out', 'Weekend', 'Smiles', 'Moments', 'Adventure', 'Days']],
    cinematic: [['Fading', 'Silent', 'Golden', 'Last', 'Distant', 'Gentle', 'Endless', 'Paper'], ['Memories', 'Light', 'Letters', 'Goodbye', 'Hope', 'Home', 'Dreams', 'Tides']],
    travel: [['Island', 'Coastal', 'Summer', 'Tropical', 'Wandering', 'Open', 'Salty', 'Sunset'], ['Roads', 'Breeze', 'Postcards', 'Escape', 'Getaway', 'Waves', 'Journey', 'Shores']],
    suspense: [['Hidden', 'Silent', 'Midnight', 'Cold', 'Shadow', 'Unseen', 'Broken', 'Dark'], ['Signals', 'Corridor', 'Witness', 'Protocol', 'Echoes', 'Trail', 'Hours', 'Files']],
    hiphop: [['Midnight', 'Concrete', 'City', 'Velvet', 'Smoke', 'Night', 'Late', 'Neon'], ['Drive', 'Blocks', 'Flow', 'Rooftop', 'Hustle', 'Lights', 'Cypher', 'Motion']],
    launch: [['Hyper', 'Zero', 'Next', 'Ignite', 'Bold', 'Power', 'Rocket', 'Neon'], ['Launch', 'Drop', 'Countdown', 'Liftoff', 'Reveal', 'Impact', 'Surge', 'Era']],
    talking: [['Quiet', 'Easy', 'Warm', 'Calm', 'Clear', 'Soft', 'Simple', 'Open'], ['Conversation', 'Thoughts', 'Notes', 'Studio', 'Talk', 'Story', 'Desk', 'Morning']],
    realestate: [['Golden', 'Marble', 'Open', 'Skyline', 'Villa', 'Sunlit', 'Grand', 'Modern'], ['Living', 'Estate', 'Terrace', 'View', 'Suite', 'Avenue', 'Residence', 'Light']],
    wedding: [['Forever', 'Always', 'Golden', 'Gentle', 'First', 'Sweet', 'Endless', 'Tender'], ['Vows', 'Dance', 'Promise', 'Love', 'Rings', 'Embrace', 'Moment', 'Hearts']],
    fitness: [['Max', 'Iron', 'Hard', 'Full', 'Beast', 'Fast', 'Turbo', 'Peak'], ['Reps', 'Power', 'Grind', 'Sprint', 'Mode', 'Pulse', 'Drive', 'Burn']],
    tech: [['Smart', 'Pixel', 'Clean', 'Next', 'Digital', 'Swift', 'Cloud', 'Neo'], ['Interface', 'Flow', 'Signal', 'Device', 'Launch', 'Logic', 'Grid', 'Wave']],
    food: [['Spicy', 'Sweet', 'Fresh', 'Sunday', 'Butter', 'Golden', 'Crispy', 'Lazy'], ['Kitchen', 'Brunch', 'Recipe', 'Pancakes', 'Market', 'Feast', 'Bites', 'Spoon']],
    fashion: [['Velvet', 'Silk', 'Chic', 'Midnight', 'Gold', 'Rose', 'Noir', 'Crystal'], ['Runway', 'Muse', 'Glam', 'Lights', 'Edition', 'Studio', 'Mirror', 'Icon']],
    gaming: [['Pixel', 'Hyper', 'Final', 'Turbo', 'Neon', 'Level', 'Power', 'Boss'], ['Rush', 'Quest', 'Arena', 'Combo', 'Respawn', 'Clutch', 'Up', 'Mode']],
    docu: [['Wild', 'Hidden', 'Deep', 'Ancient', 'Quiet', 'Green', 'Living', 'Far'], ['Planet', 'Forest', 'Rivers', 'Origins', 'Valley', 'Nature', 'World', 'Tides']],
    kids: [['Silly', 'Bouncy', 'Happy', 'Tiny', 'Giggly', 'Jolly', 'Wiggly', 'Sunny'], ['Bubbles', 'Balloons', 'Puppy', 'Party', 'Toys', 'Jellybeans', 'Hopscotch', 'Parade']],
    afro: [['Lagos', 'Sunny', 'Gold', 'Island', 'Sweet', 'Calm', 'Wave', 'Vibe'], ['Groove', 'Nights', 'Bounce', 'Rhythm', 'Steps', 'Heat', 'Love', 'Motion']],
    podcast: [['Cold', 'Raw', 'Uncut', 'Unfiltered', 'Hard', 'Unspoken', 'Honest', 'Final', 'Dangerous', 'Hidden', 'Brutal', 'Million-Dollar'], ['Truth', 'Confession', 'Question', 'Warning', 'Answer', 'Secret', 'Interview', 'Chapter', 'Headline', 'Regret', 'Mistake', 'Evidence']],
    corporate: [['Bright', 'Bold', 'New', 'Clear', 'Forward', 'Smart', 'Big', 'Open'], ['Future', 'Ideas', 'Vision', 'Progress', 'Momentum', 'Growth', 'Steps', 'Horizons']],
  };
})();

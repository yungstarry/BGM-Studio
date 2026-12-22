/* Turns a plain description ("calm piano for a wedding, 45 seconds, no drums") into studio settings.
   No AI and nothing leaves the page: it matches words against what every style is and what it's for. */
(function () {
  'use strict';
  const MG = window.MG;
  const STOP = new Set('a an the and or for with without of to in on my our your its it is that this some something like music track song background video videos sound sounds very really bit little want need i we me make please about feel feeling vibe vibes style type kind bgm no not from at by as sec secs second seconds min mins minute minutes long'.split(' '));
  // words people use -> words our styles use
  const SAY = {
    calm: 'relaxed peaceful chill ambient', chill: 'relaxed chillout lo-fi', relaxing: 'relaxed peaceful', soft: 'peaceful calm', violin: 'chamber strings orchestral', strings: 'strings orchestral', cello: 'chamber strings', sad: 'sad tragedy sentimental tragic', emotional: 'sentimental piano strings', happy: 'happy playful', upbeat: 'happy pop feel-good', cheerful: 'happy playful', fun: 'playful happy', funny: 'comedy quirky playful', silly: 'comedy quirky',
    scary: 'horror eerie', creepy: 'horror eerie', spooky: 'horror eerie supernatural', tense: 'tense suspense', thriller: 'suspense crime', exciting: 'energetic', hype: 'energetic edm trap', intense: 'intense battle action', powerful: 'powerful epic', epic: 'epic', heroic: 'heroic', inspiring: 'inspirational hopeful uplifting', motivational: 'inspirational determined', uplifting: 'uplifting hopeful',
    romantic: 'romantic romance', love: 'romantic romance', wedding: 'wedding romance romantic', proposal: 'romantic romance', birthday: 'happy playful', party: 'dance happy disco', dance: 'dance house', club: 'house dance edm', summer: 'tropical summer', beach: 'tropical summer', holiday: 'tropical travel', vacation: 'tropical travel', travel: 'travel indie tropical', roadtrip: 'indie travel', island: 'caribbean tropical',
    gym: 'gym workout trap', workout: 'workout edm', running: 'run workout phonk', sport: 'stadium sports rock', sports: 'stadium sports rock', football: 'stadium', game: 'gaming', gaming: 'gaming', esports: 'gaming', retro: '80s synthwave 8-bit', eighties: '80s synthwave', arcade: '8-bit chiptune', stream: 'gaming',
    podcast: 'podcast background', interview: 'podcast background', talking: 'podcast background', voiceover: 'background neutral', tutorial: 'background technology', explainer: 'corporate technology', presentation: 'corporate', business: 'corporate', company: 'corporate', startup: 'technology corporate', app: 'technology product', product: 'product technology', gadget: 'technology', ad: 'corporate pop', commercial: 'corporate pop', tech: 'technology', phone: 'technology', ai: 'technology', science: 'curious technology documentary',
    cooking: 'cooking swing jazz', food: 'cooking', recipe: 'cooking', kitchen: 'cooking', restaurant: 'lounge jazz', coffee: 'lo-fi jazz bossa', cafe: 'french bossa', study: 'lo-fi beats', sleep: 'ambient peaceful', meditation: 'ambient peaceful', yoga: 'ambient peaceful', spa: 'ambient peaceful', rain: 'lo-fi ambient', night: 'laid back night',
    house: 'house', realestate: 'estate elegant', property: 'estate elegant', luxury: 'luxury elegant', elegant: 'elegant', classy: 'elegant lounge', fashion: 'fashion runway', runway: 'fashion runway', makeup: 'beauty pop', beauty: 'beauty pop', fitness: 'fitness workout', car: 'phonk trap confident', cars: 'phonk trap confident', drift: 'phonk',
    kids: 'children’s playful', children: 'children’s playful', baby: 'lullaby children’s', toys: 'children’s playful', cartoon: 'comedy quirky', pets: 'comedy playful', cat: 'comedy playful', dog: 'playful happy', nature: 'nature beautiful', wildlife: 'nature world', forest: 'nature ambient', history: 'documentary orchestral', space: 'sci-fi space', scifi: 'sci-fi', future: 'sci-fi future technology', robot: 'electronic sci-fi',
    detective: 'noir crime investigation', crime: 'crime investigation', mystery: 'mystery mysterious', noir: 'noir', chase: 'chase action', action: 'action chase', fight: 'battle action', fighting: 'battle action',
    fast: 'fast-paced', speed: 'fast-paced rush', race: 'race chase', racing: 'drift phonk rush breakbeat', adrenaline: 'action rush chase', pursuit: 'chase', escape: 'chase', getaway: 'spy chase', rush: 'rush', stunt: 'action breakbeat', stunts: 'action breakbeat', parkour: 'breakbeat action', explosion: 'action trailer', extreme: 'action metal', skate: 'punk ska', skateboard: 'punk ska', skateboarding: 'punk ska', bmx: 'punk breakbeat', motocross: 'metal punk', motorbike: 'metal phonk', motorcycle: 'metal phonk', snowboard: 'punk breakbeat', snowboarding: 'punk breakbeat', skiing: 'punk breakbeat', surfing: 'surf', surf: 'surf', fpv: 'drum bass',
    spy: 'spy', heist: 'heist spy', agent: 'spy', secret: 'spy', robbery: 'heist crime', warrior: 'war battle', warriors: 'war battle', samurai: 'war battle', army: 'war drumline', military: 'march drumline', marching: 'march drumline', horse: 'cavalry western', horses: 'cavalry western', knights: 'cavalry fantasy', circus: 'circus', cyberpunk: 'cyberpunk', rave: 'rave techno', boxing: 'gym drumline', hockey: 'metal punk', basketball: 'drumline hip-hop', battle: 'battle', war: 'battle epic', trailer: 'trailer', movie: 'orchestral drama', film: 'orchestral drama', fantasy: 'fantasy adventure', adventure: 'adventure', medieval: 'celtic fantasy', irish: 'celtic celtic folk', scottish: 'celtic celtic folk', viking: 'celtic battle epic', cowboy: 'western', western: 'western', desert: 'desert world', arabic: 'desert world',
    african: 'afrobeats highlife', lagos: 'afrobeats', nigerian: 'afrobeats highlife', naija: 'afrobeats', afro: 'afrobeats', latin: 'latin salsa reggaeton', spanish: 'latin', brazilian: 'bossa', jamaican: 'reggae dancehall', french: 'french', rap: 'hip-hop trap', beat: 'hip-hop beats', beats: 'hip-hop beats', drill: 'drill', lofi: 'lo-fi', hiphop: 'hip-hop', rnb: 'r&b', soul: 'soul neo', gospel: 'soul', techno: 'techno', edm: 'edm', dnb: 'drum bass', orchestral: 'orchestral', classical: 'classical chamber', orchestra: 'orchestral', cinematic: 'orchestral drama', ambient: 'ambient', acoustic: 'acoustic folk', country: 'folk acoustic western', rock: 'rock', metal: 'metal rock', punk: 'punk rock', guitar: 'acoustic guitar', ukulele: 'ukulele acoustic', church: 'space orchestral', organ: 'space sci-fi', christmas: 'toy box beautiful',
  };
  // whole families of words that mean the same to us
  for (const [words, means] of [
    ['podtease', 'trailer'], ['confession confess testimony vulnerable trauma', 'sentimental drama emotional'], ['truth exposed revealed reveal shocking warning controversy controversial', 'ominous dramatic trailer'], ['founder entrepreneur ceo millionaire billionaire rich wealth', 'determined confident inspirational'],
    // speed, sport and fights
    ['quick rapid turbo nitro crazy insane wild frantic', 'fast-paced rush energetic'], ['formula f1 nascar rally racer racers supercar supercars motorsport', 'rush drum bass phonk'], ['cycling cycle bike bikes biking marathon triathlon jogging sprinting athlete athletes athletics cardio crossfit', 'workout edm breakbeat'],
    ['skydiving bungee wingsuit paragliding snowmobile rollercoaster downhill', 'drum bass punk rush'], ['karate mma ufc kickboxing martial knockout wrestling wrestler fighter fighters', 'battle action gym trap'], ['ninja ninjas kungfu', 'war battle action'], ['tennis soccer cricket rugby volleyball baseball league tournament goal goals match olympics olympic', 'stadium sports rock'],
    ['triumph triumphant victory victorious win winner winners winning champion champions championship glory medal', 'heroic stadium powerful'], ['aggressive angry anger rage raging brutal furious fierce violent savage ruthless', 'metal phonk intense'], ['gritty dirty heavy', 'metal trap rock'], ['strong bold tough fearless', 'powerful confident'], ['energy energized lively pumping pumped', 'energetic workout dance'], ['swagger swag badass cool', 'confident laid back'],
    // danger, crime and fear
    ['police cop cops fbi swat', 'chase crime investigation'], ['criminal criminals prison gangster gangsters mafia thief thieves', 'crime noir'], ['bomb explosive blast destruction disaster apocalypse', 'action trailer battle'], ['danger dangerous panic nervous anxiety stress stressful deadline countdown', 'race tense anxious suspense'], ['zombie zombies monster monsters demon ghost ghosts haunted haunting evil nightmare vampire witch halloween disturbing', 'horror eerie supernatural'], ['weird strange odd', 'mystery quirky'],
    // stories and faraway places
    ['superhero superheroes hero heroes', 'heroic epic adventure'], ['dragon dragons wizard kingdom castle quest', 'fantasy adventure orchestral'], ['magic magical fairy fairytale princess enchanted mystical', 'fantasy dreamy wonder'], ['pirate pirates sailing voyage ship', 'adventure celtic'], ['alien aliens galaxy universe cosmos cosmic planet planets rocket astronaut moon stars', 'space sci-fi'], ['soldier soldiers navy troops tank', 'war march battle'], ['veteran veterans patriotic american', 'march heroic resolute'], ['tribal ancient gladiator gladiators spartan empire', 'war drums epic percussion'], ['dramatic', 'drama epic orchestral'],
    ['ocean sea underwater whale whales river lake waterfall mountain mountains landscape landscapes sunrise bird birds animals animal', 'nature beautiful documentary'], ['aerial flying flight airplane plane climbing', 'uplifting hopeful orchestral'], ['safari lion elephant', 'world nature'], ['hiking camping campfire fishing outdoors outdoor', 'folk nature free'], ['farm farming countryside village tractor truck trucks bluegrass banjo cowboys', 'country folk western'], ['egypt egyptian turkish persian moroccan sahara', 'desert world'], ['japanese japan chinese china asian', 'world mysterious'], ['indian bollywood', 'world dance'], ['mexican mexico cuban cuba colombian tango samba bachata cumbia flamenco', 'latin salsa merengue'], ['italian italy greek', 'french romantic'], ['hawaiian hawaii', 'ukulele tropical caribbean'],
    // weather and the time of day
    ['fire flames storm thunder lightning volcano tornado', 'epic intense battle'], ['winter snow snowy ice frozen', 'beautiful wonder toy box'], ['autumn rainy cozy cosy comfy fireplace', 'lo-fi acoustic sentimental'], ['morning sunny sunshine', 'happy hopeful acoustic'], ['evening dusk', 'lounge laid back'], ['city urban street streets downtown subway skyline', 'hip-hop rap confident'],
    // feelings
    ['loss grief funeral memorial tribute goodbye farewell crying cry tears heartbreak heartbroken breakup lonely loneliness depressed pain', 'sad tragedy sentimental'], ['tender touching heartfelt heartwarming warm family mother mom dad father parents grandma friendship', 'sentimental hopeful acoustic'], ['memory memories childhood flashback remember', 'sentimental piano nostalgic'], ['hope faith healing recovery graduation charity nonprofit donation volunteer community', 'hopeful inspirational uplifting'], ['prayer worship praise spiritual heaven angel angels', 'peaceful beautiful uplifting'], ['cute adorable sweet kitten puppy', 'playful children’s happy'], ['ethereal floating heavenly airy weightless', 'ambient dreamy'], ['sexy sensual seductive sultry', 'r&b neo soul'], ['sleepy bedtime newborn pregnancy maternity', 'lullaby peaceful'], ['bored', 'lo-fi laid back'], ['quiet gentle subtle mellow tranquil serene', 'peaceful relaxed ambient'], ['electricguitar', 'rock metal punk'],
    // what the video is for
    ['anniversary valentine valentines engagement engaged bride groom honeymoon marriage couple couples', 'romantic romance wedding'], ['celebration celebrate celebrating fireworks newyear congratulations', 'festival disco euphoric happy'], ['concert', 'stadium edm'], ['parade', 'drumline march'], ['carnival', 'circus merengue'], ['prank pranks fail fails blooper bloopers meme memes joke jokes goofy wacky clumsy', 'comedy quirky mischievous'], ['tiktok reels reel shorts viral trendy', 'pop confident dance'], ['youtube vlogger vlogging daily', 'vlog'], ['intro outro logo ident', 'opener hype electro'], ['slideshow photo photos photography portfolio', 'piano hopeful acoustic'], ['timelapse hyperlapse', 'minimalism curious ambient'], ['unboxing review', 'technology curious'], ['haul grwm skincare perfume jewelry jewellery watch watches cosmetics salon hair', 'fashion elegant beauty'], ['shoes sneakers streetwear clothes outfit outfits', 'fashion hip-hop confident'], ['shopping sale sales discount promo promotion offer blackfriday', 'pop dance confident energetic'],
    ['event conference webinar meeting office keynote professional money bank banking finance insurance investment investing law legal', 'corporate'], ['crypto bitcoin stocks trading software coding programming code data cloud digital website internet robotics', 'technology electronic'], ['hacker hackers hacking', 'cyberpunk technology pulses'], ['medical health healthcare doctor doctors hospital pharmacy clinic nurse', 'corporate hopeful'], ['lab dna biology chemistry physics', 'curious technology documentary'], ['news journalism politics political election court report', 'investigative pulses documentary'], ['school college university classroom teacher student students education educational learning lesson course', 'curious background corporate'], ['homework studying exam exams concentration focus work working productivity', 'lo-fi beats'], ['reading book books poetry poem story storytelling narration audiobook', 'piano thoughtful ambient'], ['success achievement ambition hustle grind mindset discipline', 'motivational determined inspirational'], ['construction architecture engineering factory industrial industry', 'technology corporate determined'], ['interior design decor furniture home', 'estate elegant'], ['art painting drawing artist museum gallery', 'curious minimalism elegant'], ['swimming diving', 'tropical ambient'], ['garden gardening', 'acoustic folk'], ['highway', 'indie country'], ['thanksgiving easter', 'acoustic hopeful'],
    // kinds of music
    ['vintage twenties 1920s', 'swing lounge jazz'], ['bigband', 'swing jazz'], ['sixties fifties', 'surf swing'], ['seventies 70s', 'disco funk'], ['nineties 90s oldschool boombap', 'boom bap breakbeat'], ['kpop', 'pop dance'], ['ballet waltz', 'classical chamber'], ['polka', 'french circus'], ['blues', 'noir soul jazz'], ['dubstep', 'edm bass hype'], ['trance', 'rave festival'], ['jungle', 'drum bass breakbeat'], ['hardcore', 'hardstyle metal'], ['grunge emo', 'rock punk'], ['vaporwave', 'synthwave'], ['8bit', '8-bit chiptune'], ['symphony symphonic', 'orchestral'], ['harp', 'beautiful dreamy'], ['flute', 'celtic nature'], ['sax saxophone', 'jazz lounge'], ['trumpet', 'jazz march'], ['choir', 'epic space'],
  ]) for (const w of words.split(' ')) SAY[w] = SAY[w] ? SAY[w] + ' ' + means : means;
  const LEAD = [['electric piano|rhodes|keys', 'rho'], ['piano', 'piano'], ['violin|fiddle', 'solo'], ['strings', 'vln'], ['cello', 'vc'], ['ocarina|whistle|whistling', 'oca'], ['flute', 'flute'], ['clarinet', 'clar'], ['oboe', 'oboe'], ['sax|saxophone', 'sax'], ['trumpet', 'tpt'], ['harmonica', 'harm'], ['french horn', 'horn'], ['organ', 'organ'], ['accordion', 'acc'], ['electric guitar', 'eg'], ['acoustic guitar|guitar', 'ag'], ['vibraphone|vibes solo', 'vibes'], ['marimba', 'marimba'], ['xylophone', 'xylo'], ['glockenspiel', 'glock'], ['kalimba', 'kal'], ['steel drum|steel drums|steelpan|steel pan', 'steel'], ['hang drum|handpan', 'hang'], ['zither', 'zither'], ['choir', 'choir'], ['vocal|vocals|vocal chop', 'vox'], ['synth', 'slead'], ['bells|bell', 'sig']];
  // naming a kind of music says more than naming what it's for
  const KIND = new Set('house techno edm trap drill phonk afrobeats afro amapiano highlife dancehall reggae reggaeton salsa bossa jazz swing funk disco soul rnb rock metal folk celtic irish western synthwave lofi hiphop dnb garage pop indie orchestral classical ambient ukulele tropical noir horror march 8-bit chiptune punk hardstyle rave breakbeat surf drumline ska merengue soukous cyberpunk action country bluegrass blues tango samba bachata cumbia flamenco dubstep trance grunge kpop'.split(' '));
  // styles with a strong flavour of their own wait until somebody asks for it
  const ODD = { surf: 'surf|surfing|beach|sixties|retro|guitars?|rock', outlaw: 'western|cowboys?|horses?|desert|outlaws?|guitars?', runaway: 'circus|carnival|clowns?|kids|children|funny|comedy|silly', rap: 'rap|rapper|rappers|hiphop|beats?' };
  // how the track opens; the first one that fits counts
  const GO = '(?:starts?|starting|begins?|beginning|opens?|opening)', JUST = '(?:the |a |an |just |only |some )*';
  const OPEN = [
    ['cold', `(?:no|without(?: an?)?|skip(?: the)?) (?:slow )?(?:intro|introduction|start|build ?up)|(?:not|\\w+n[’']t|never) ${GO} (?:slow|slowly|quiet|quietly)|${GO} (?:straight|right|immediately|instantly|at once|strong|hard|loud|fast|big|at full \\w+)(?: (?:in|away|off))?|straight in|from the (?:first second|very start|get[- ]go)`],
    ['hit', `${GO} with ${JUST}(?:big |huge |loud )?(?:hit|bang|boom|impact|explosion)|big hit first`],
    ['beat', `${GO} with ${JUST}(?:drums?|beat|percussion)|(?:drums?|beat) (?:intro|first)`],
    ['riff', `${GO} with ${JUST}(?:riff|guitars?|bass ?line|bass|groove)|riff first`],
    ['hook', `${GO} with ${JUST}(?:tune|melody|hook|piano|violin|flute|lead)|(?:tune|melody|hook) first`],
    ['tease', `muffled|filtered(?: intro)?`],
    ['slow', `${GO} (?:slow|slowly|quiet|quietly|soft|softly|calm|calmly|small|gentle|gently)|(?:slow|long|quiet|soft) (?:intro|start|build ?up)`],
    ['short', `(?:short|quick|brief) (?:intro|start)`],
  ];
  // the montage that opens an interview goes by many names (and spellings)
  const TEASE = '(?:trailers?|intros?|teasers?|thrill?ers?|trill?ers?|openers?|openings?|montages?|promos?|hooks?|previews?|highlights?)', PODCAST = new RegExp(`(?:podcasts?|pod ?cast|podcst|podcats?|interview|episode|show)(?: cast| video| episode)?[ -]${TEASE}|${TEASE} (?:for|of|to) (?:a |an |my |the |our )?(?:podcasts?|interview|episode)|diary of (?:a |the )?ceo|\\bdoac\\b|cold[ -]open(?:s|ing)?`, 'g');
  const has = (t, words) => new RegExp('(?:^|[^a-z])(?:' + words + ')(?:$|[^a-z])').test(t);
  let index = null;
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // café and cafe are the same word
  const split = (s) => plain(s).split(/[^a-z0-9&’-]+/).filter(Boolean);
  function build() {
    index = [];
    for (const key of MG.STYLE_ORDER) {
      const st = MG.STYLES[key];
      st.flavors.forEach((f, i) => {
        const t = f.genres ? [f.genres, f.moods] : [MG.CINE.TAGS[f.concept][0], MG.CINE.TAGS[f.concept].slice(1).flat()];
        index.push({ style: key, flavor: i, f, name: split(f.fname), genres: split(t[0].join(' ')), moods: split(t[1].join(' ')), group: split(st.name + ' ' + st.blurb + ' ' + st.words) });
      });
    }
  }
  /** Returns the settings the words ask for, the best matching styles, and what was understood. */
  MG.describe = function (text) {
    if (!index) build();
    let t = ' ' + plain(text).replace(/lo[ -]?fi/g, 'lofi').replace(/hip[ -]?hop/g, 'hiphop').replace(/sci[ -]?fi/g, 'scifi').replace(/real[ -]estate/g, 'realestate').replace(/voice[ -]?over/g, 'voiceover').replace(/road[ -]trip/g, 'roadtrip').replace(/r ?& ?b|r ?n ?b\b/g, 'rnb').replace(/(?:19)?80['’]?s\b/g, 'eighties').replace(/(for |of |about |only )?\b(?:19)?([79]0)['’]?s\b(?! (?:long|ads?|videos?|clips?|spots?|reels?|trailers?|intros?))/g, (all, before, n) => before ? all : n === '70' ? 'seventies' : 'nineties').replace(/(?:19)?60['’]?s (?=surf|rock|spy|pop|soul|music|style|vibe)/g, 'sixties ').replace(PODCAST, ' podtease ').replace(/haunted (?:house|mansion)/g, 'haunted').replace(/(?:house|home|apartment|condo) tour|open house|house for sale/g, 'realestate').replace(/drum ?(?:and|&|n) ?bass/g, 'dnb').replace(/fast[ -]?paced|up[ -]?tempo|high[ -]?(?:speed|octane|tempo)/g, 'fast').replace(/non[ -]?stop/g, 'nonstop').replace(/high[ -]energy/g, 'energetic').replace(/action[ -]packed/g, 'action').replace(/new year(?:'s|s)?(?: eve)?/g, 'newyear').replace(/black friday/g, 'blackfriday').replace(/time[ -]lapse/g, 'timelapse').replace(/old[ -]school/g, 'oldschool').replace(/boom[ -]bap/g, 'boombap').replace(/k-pop/g, 'kpop').replace(/8[ -]bit/g, '8-bit').replace(/drone (?=shots?|footage|videos?|views?|clips?|film)/g, 'aerial ') + ' ';
    const out = { said: [], mute: [] };
    if (t.includes(' podtease ')) out.said.push('podcast trailer');
    // what to leave out
    const off = { drums: 'drums?|beat|percussion', bass: 'bass', chords: 'chords', melody: 'melody|lead|tune' };
    for (const p in off) t = t.replace(new RegExp('(?:no|without(?: any)?|minus) (?:' + off[p] + ')(?![a-z])', 'g'), () => { out.mute.push(p); out.said.push('no ' + p); return ' '; });
    if (has(t, '(?:only|just)(?: the)? drums|drums only')) { out.mute.push('bass', 'chords', 'melody', 'extras'); out.said.push('only drums'); }
    // how it starts
    if (has(t, 'chorus first|(?:starts?|begins?|opens?) (?:with|on|in|at) the (?:chorus|drop)')) { out.shape = 'front'; out.start = 'cold'; t = t.replace(/(?:starts?|begins?|opens?) (?:with|on|in|at) the (?:chorus|drop)|chorus first/, ' '); } else for (const [id, words] of OPEN) {
      const x = new RegExp('(?:^|[^a-z])((?:' + words + '))(?![a-z])').exec(t); if (!x) continue;
      out.start = id; out.said.push(MG.FORM.STARTS[id].toLowerCase());
      t = t.replace(x[1], ' ' + (/piano|violin|flute|guitar/.exec(x[1]) || [''])[0] + ' '); break;
    }
    // length
    let m = /(\d{1,2}):(\d{2})/.exec(t); if (m) out.duration = +m[1] * 60 + +m[2];
    else if ((m = /(\d+(?:\.\d+)?)\s*-?\s*(?:minutes?|mins?)(?![a-z])/.exec(t))) out.duration = Math.round(+m[1] * 60);
    else if ((m = /(\d{1,3})\s*-?\s*(?:seconds?|secs?|s)(?![a-z])/.exec(t))) out.duration = +m[1];
    if (out.duration) { out.duration = Math.max(10, Math.min(300, out.duration)); t = t.replace(m[0], ' '); out.said.push(Math.floor(out.duration / 60) + ':' + String(out.duration % 60).padStart(2, '0')); }
    if ((m = /(\d{2,3})\s*bpm/.exec(t))) { out.bpm = Math.max(50, Math.min(180, +m[1])); out.said.push(out.bpm + ' BPM'); }
    // lead instrument
    for (const [w, k] of LEAD) if (has(t, w)) { const id = k === 'ag' && !has(t, 'acoustic') && has(t, 'rock|metal|punk|surf|indie|funk|ska|spy|action|electric') ? 'eg' : k; out.lead = id; out.said.push(MG.CINE.LEADS[id].toLowerCase() + ' lead'); break; }
    t = t.replace(/electric guitars?/g, ' electricguitar ');
    // mood words that change the settings
    if (has(t, 'sad|dark|melancholic|melancholy|moody|scary|sinister')) out.scale = 'minor'; else if (has(t, 'happy|bright|sunny|cheerful|joyful')) out.scale = 'major';
    if (has(t, 'fade out|fades out|fade-out')) out.ending = 'fade'; else if (has(t, 'big finish|big ending|hard ending|stinger')) out.ending = 'stinger';
    out.pace = has(t, 'slow|slower|slowly') ? -1 : has(t, 'fast|faster|quick|rapid|speed|racing|adrenaline|frantic|turbo|nitro') ? 1 : 0;
    if (out.pace) out.said.push(out.pace > 0 ? 'fast' : 'slow');
    out.push = has(t, 'calm|soft|gentle|quiet|subtle|minimal|relaxing|peaceful|sleep') ? -2 : has(t, 'intense|hard|hype|powerful|huge|aggressive|angry|brutal|energetic|explosive|adrenaline|extreme|frantic|insane') ? 2 : 0;
    if (out.shape) { /* the chorus comes first */ } else if (has(t, 'nonstop|full speed|relentless|no breaks?|never stops?')) out.shape = 'speed'; else if (has(t, 'pauses?|silences?|punch ?lines?|key lines?|dead stops?|stops? (?:and|&) (?:drops?|go|starts?)|hard cuts?')) out.shape = 'stops'; else if (has(t, 'builds?|building|build up|grows?|growing|crescendo')) out.shape = 'build'; else if (has(t, 'drops?')) out.shape = has(t, 'trailer|cinematic|orchestral|epic') ? 'drop' : 'drops'; else if (has(t, 'verse|verses|chorus|like a song')) out.shape = 'verse'; else if (has(t, 'steady|constant|loop')) out.shape = 'flat';
    if (out.shape) out.said.push(MG.CINE.SHAPES[out.shape].toLowerCase());
    // the style
    const asked = split(t).filter((w) => !STOP.has(w) && !/^\d+$/.test(w)), want = [];
    for (const w of asked) { const k = KIND.has(w) ? 2 : 1; want.push([w, 1.6 * k]); for (const x of (SAY[w] || '').split(' ')) if (x) want.push([x, 0.9 * k]); }
    const near = (list, w) => list.some((x) => x === w || (w.length > 4 && x.length > 4 && Math.abs(w.length - x.length) < 4 && (x.startsWith(w.slice(0, -1)) || w.startsWith(x.slice(0, -1)))));
    const rank = index.map((e) => {
      let s = 0;
      for (const [w, k] of want) s += k * (near(e.name, w) ? 3 : 0) + k * (near(e.genres, w) ? 2.2 : 0) + k * (near(e.moods, w) ? 1.6 : 0) + k * (near(e.group, w) ? 1.8 : 0);
      if (out.lead && s && e.f.band && e.f.band.lead.includes(out.lead)) s += 1.5;
      if (e.name.some((n) => ODD[n] && !has(t, ODD[n]))) s *= 0.6;
      if (e.style === 'podcast' && has(t, 'podtease')) s += 14; // asked for by name
      if (out.pace && s) s += out.pace * (e.f.def - 100) / 40;
      if (out.push && s) s += out.push * ((e.f.energy || MG.STYLES[e.style].energy) - 6) / 4;
      return [s, e];
    }).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]);
    if (rank.length && asked.length === 1 && /^podcasts?$/.test(asked[0])) { for (const x of rank) if (x[1].style === 'podcast') x[0] = rank[0][0]; rank.sort((a, b) => b[0] - a[0]); } // just "podcast" can mean the trailer as well as the music under the talk
    out.asked = asked;
    out.rank = rank.map(([score, e]) => ({ score, style: e.style, flavor: e.flavor }));
    if (rank.length) out.styles = out.rank.filter((x) => x.score >= rank[0][0] * 0.82).slice(0, 5);
    return out;
  };
})();

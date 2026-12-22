/* More words for track names. A name is one word from the first list and one from the second, chosen by the track number.
   (Tracks already in someone's library keep the name they were saved with.) */
(function () {
  'use strict';
  const MG = window.MG;
  const add = (lists, a, b) => [a, b].forEach((txt, i) => { lists[i] = [...new Set(lists[i].concat(txt.split(',').map((w) => w.trim())))]; });

  const W = MG.CINE.WORDS;
  add(W.dark, 'Sleepless,Grey,Severed,Quiet,Bitter,Shallow,Rusted,Withered,Haunted,Vacant,Starless,Forsaken,Distant,Drowned,Splintered,Hidden,Ashen,Frozen,Restless,Uneasy,Lost,Veiled,Final,Iron,Moonless,Stolen,Tangled,Dim',
    'Hallway,Silence,Basement,Echo,Lullaby,Footsteps,Secret,Winter,Doorway,Marsh,Suspect,Whisper,Cellar,Fog,Shoreline,Portrait,Stairwell,Testimony,Passage,Omen,Vigil,Chapel,Threshold,Lake,Pattern,Descent,Alarm,Archive');
  add(W.heroic, 'Fearless,Silver,Mighty,Unyielding,Victorious,Blazing,Royal,Final,Eternal,Bold,Scarlet,Valiant,Towering,Restless,Immortal,Ancient,Wild,Fierce,Radiant,Steel,Sovereign,Daring,Marching,Untamed,Glorious,Savage,Higher,Marble',
    'Horizon,Kingdom,Vanguard,Citadel,Triumph,Crusade,Battalion,Fortress,Anthem,Odyssey,Warpath,Torch,Champion,Conquest,Throne,Battlefield,Armada,Resolve,Reckoning,Colossus,Beacon,Shield,Uprising,Arena,Journey,Victory,Dynasty,Falcon');
  add(W.gentle, 'Tiny,Silent,Pale,Golden,Hushed,Lingering,Soft,Wandering,Half-Remembered,Autumn,Distant,Fragile,Warm,Sleeping,Patient,Silver,Unfinished,Faraway,Blue,Kind,Careful,Lost,Evening,Woven,Clear,Second,Open,Last',
    'Lullaby,Raindrops,Meadow,Harbour,Postcard,Staircase,Candle,Shoreline,Promise,Reflection,Feather,Cradle,Afternoon,Bridge,Nursery,Echo,Melody,Hallway,Daylight,Willow,Diary,Kitchen,Station,Petals,Lake,Reunion,Handwriting,Horizon');
  add(W.night, 'Crooked,Dim,Smoky,Slow,Lonely,Expensive,Blue,Whiskey,Broken,Silver,Wet,Late,Quiet,Empty,Restless,Stolen,Tarnished,Sleepless,Third,Dirty,Lost,Unmarked,Foggy,Hollow,Final,Gilded,Bitter,Uptown',
    'Streetlight,Trenchcoat,Suspect,Taxi,Pavement,Ashtray,Witness,Informant,Jukebox,Saxophone,Alley,Envelope,Rooftop,Bar Stool,Affair,Payphone,Fedora,Elevator,Bridge,Nightcap,Window,Partner,Staircase,Blackmail,Waltz,Curfew,Evidence,Ledger');
  add(W.space, 'Interstellar,Frozen,Luminous,Parallel,Magnetic,Weightless,Outer,Neon,Hidden,Spectral,Synthetic,Eternal,Drifting,Dark,Radiant,Cobalt,Sleeping,Hyper,Analog,Virtual,Fading,Crystal,Quantum,Astral,Lost,Titanium,Celestial,Remote',
    'Orbit,Nebula,Satellite,Eclipse,Voyager,Station,Pulsar,Colony,Antenna,Capsule,Galaxy,Launchpad,Comet,Module,Atmosphere,Transmission,Star Map,Corridor,Reactor,Telescope,Moonrise,Airlock,Beacon,Constellation,Frontier,Archive,Descent,Particle');
  add(W.west, 'Golden,Rusty,Silent,Broken,Sunburnt,Wild,Hollow,Amber,Scorched,Crimson,Long,Restless,Windswept,Forgotten,Lost,Painted,Empty,Thirsty,Iron,Barren,Weathered,Distant,Ancient,Faded,Hidden,Bitter,Slow,Sandstone',
    'Horizon,Saddle,Saloon,Oasis,Crossing,Prairie,Gulch,Market,Nomad,Sundown,Campfire,Ridge,Bandit,Spurs,Valley,Temple,Tumbleweed,Horseman,Gorge,Well,Railway,Scorpion,Plains,Settlement,Drifter,Sandstorm,Homestead,Lantern');
  add(W.quirky, 'Giggling,Topsy,Silly,Bouncing,Peculiar,Grumpy,Fizzy,Muddled,Hiccup,Cheeky,Clumsy,Jolly,Zigzag,Fancy,Dizzy,Runaway,Bumbling,Invisible,Pocket,Tickled,Tangled,Hopping,Spotted,Whistling,Puzzled,Overgrown,Accidental,Sleepy',
    'Goose,Umbrella,Bicycle,Sandwich,Moustache,Pickle,Kazoo,Hamster,Contraption,Slippers,Pancake,Postman,Balloon,Biscuit,Wizard,Suitcase,Turnip,Recipe,Beetle,Doorbell,Robot,Marmalade,Magician,Pigeon,Laundry,Cupcake,Gnome,Escapade');

  const N = MG.NAME_WORDS;
  const more = {
    action: ['Full,Blackout,Zero,Loose,Hot,Flash,Double,Wired,Steel,Crash,Chrome,Vicious,Midnight,Hard,Terminal,Nitro,Savage,Ten-Second,Rooftop,Broken,Loaded,Point-Blank,High-Speed,Lightning,Relentless,Molten,Black,Armed,Violent,Last', 'Overtake,Fuse,Sprint,Rush,Strike,Countdown,Engine,Asphalt,Lap,Trigger,Detonator,Target,Crossfire,Exit,Convoy,Rampage,Shutdown,Burnout,Horsepower,Warhead,Freefall,Backfire,Chase,Blitz,Barricade,Tunnel,Bullet,Checkpoint,Turbine,Fallout'],
    launch: ['Rocket,Turbo,Prime,Instant,Ultra,Neon,Zero,First,Maximum,Rapid,Bright,Sonic,Live,Power,Fresh,Launch', 'Countdown,Reveal,Ignition,Liftoff,Moment,Boost,Signal,Velocity,Breakthrough,Spark,Stage,Impact,Headline,Premiere,Surge,Wave'],
    upbeat: ['Lucky,Cheerful,Breezy,Jolly,Lemon,Shiny,Dancing,Playful,Colourful,Easy,Glowing,Peachy,Skipping,Bubbly,Lively,Carefree', 'Sunshine,Steps,Picnic,Confetti,Lemonade,Parade,Playground,High Five,Bicycle,Balloons,Saturday,Friends,Melody,Mood,Garden,Holiday'],
    chill: ['Mellow,Dusty,Warm,Slow,Blue,Drowsy,Velvet,Foggy,Gentle,Faded,Autumn,Floating,Calm,Moonlit,Idle,Purple', 'Vinyl,Balcony,Bookshop,Raindrops,Headphones,Blanket,Pages,Skyline,Lamp,Café,Homework,Daydream,Commute,Cassette,Drizzle,Houseplants'],
    epic: ['Fearless,Golden,Mighty,Ancient,Towering,Untold,Silver,Eternal,Bold,Burning,Highland,Royal,Stormy,Sacred,Roaring,Unbroken', 'Quest,Mountain,Legend,Empire,Journey,Passage,Banner,Valley,Fortress,Dawn,Crossing,Peaks,Saga,Realm,Expedition,Glory'],
    travel: ['Tropical,Barefoot,Sunny,Turquoise,Passport,Palm,Golden,Faraway,Lazy,Mango,Drifting,Coral,Wild,Sandy,Warm,Endless', 'Lagoon,Ferry,Beach,Horizon,Airport,Coastline,Hammock,Boardwalk,Map,Weekend,Balcony,Reef,Souvenir,Harbour,Trail,Sunrise'],
    suspense: ['Hidden,Silent,Cold,Restless,Locked,Shifting,Uneasy,Dark,Final,Narrow,Vanishing,Hollow,Midnight,Secret,Creeping,Unknown', 'Trace,Corridor,Motive,Clue,Pursuit,Witness,Alarm,Shadow,Basement,Tunnel,Suspect,Signal,Threshold,Deadline,Silence,Code'],
    hiphop: ['Concrete,Gold,Midnight,Heavy,Smooth,Uptown,Raw,Chrome,Corner,Velvet,Cold,Loud,Southside,Lowkey,Rooftop,Double', 'Blocks,Cipher,Hustle,Bounce,Sneakers,Skyline,Subway,Frequency,Crown,Swagger,Boulevard,Mixtape,Freestyle,Mirror,Tempo,Avenue'],
    afro: ['Lagos,Golden,Sweet,Dancing,Sunset,Vibrant,Hot,Savannah,Electric,Palm,Royal,Midnight,Coastal,Happy,Mellow,Drumming', 'Rhythm,Party,Groove,Street,Market,Carnival,Breeze,Wahala,Celebration,Drums,Weekend,Fire,Dancefloor,Heatwave,Festival,Island'],
    corporate: ['Forward,Shared,Open,Steady,Clear,Rising,Better,Confident,Modern,Simple,Connected,Smart,Positive,Strong,Focused,Bright', 'Growth,Progress,Partners,Strategy,Purpose,Momentum,Teamwork,Ideas,Milestone,Horizon,Pathway,Foundation,Solutions,Insight,Success,Tomorrow'],
    talking: ['Soft,Friendly,Warm,Quiet,Simple,Open,Honest,Easy,Neutral,Gentle,Clear,Calm,Steady,Light,Casual,Cozy', 'Conversation,Studio,Chat,Story,Interview,Notes,Desk,Question,Episode,Coffee,Answer,Microphone,Thoughts,Lesson,Corner,Backdrop'],
    tech: ['Digital,Silicon,Binary,Minimal,Glass,Wireless,Smart,Clean,Virtual,Neural,Chrome,Precise,Liquid,Micro,Modular,Glowing', 'Interface,Circuit,Pixel,Network,Prototype,Cursor,Dashboard,Processor,Signal,Cloud,Display,Sensor,Update,Protocol,Device,Machine'],
    realestate: ['Marble,Skyline,Elegant,Private,Polished,Sunlit,Golden,Grand,Modern,Coastal,Penthouse,Crystal,Quiet,Refined,Open,Velvet', 'Terrace,Lobby,Residence,Suite,Staircase,Estate,View,Courtyard,Loft,Villa,Gallery,Balcony,Garden,Doorway,Poolside,Address'],
    wedding: ['Forever,Tender,White,Blooming,True,Golden,Endless,Whispered,First,Lace,Candlelit,Graceful,Gentle,Sweet,Promised,Beloved', 'Vows,Dance,Bouquet,Aisle,Promise,Rings,Embrace,Veil,Petals,Blessing,Toast,Garden,Keepsake,Honeymoon,Heartbeat,Ever After'],
    fitness: ['Relentless,Heavy,Explosive,Iron,Final,Rapid,Hard,Unstoppable,Burning,Fierce,Peak,Electric,Extra,Raw,Full,Turbo', 'Reps,Sprint,Sweat,Set,Burn,Push,Pulse,Knockout,Interval,Adrenaline,Round,Power,Muscle,Workout,Limit,Endurance'],
    food: ['Spicy,Honey,Buttery,Fresh,Zesty,Toasted,Sweet,Rustic,Lemon,Crispy,Cinnamon,Sizzling,Warm,Peppery,Golden,Homemade', 'Kitchen,Skillet,Basil,Recipe,Brunch,Bistro,Oven,Picnic,Dessert,Market,Spoon,Bakery,Appetite,Pantry,Supper,Espresso'],
    fashion: ['Velvet,Satin,Chrome,Bold,Vogue,Sleek,Silk,Midnight,Glossy,Sharp,Electric,Luxe,Noir,Crystal,Backstage,Couture', 'Runway,Silhouette,Heels,Mirror,Lookbook,Spotlight,Catwalk,Pose,Season,Atelier,Fabric,Entrance,Flash,Wardrobe,Statement,Front Row'],
    gaming: ['Pixel,Final,Hyper,Turbo,Cyber,Retro,Secret,Level,Glitch,Epic,Neon,Rapid,Bonus,Mega,Critical,Arcade', 'Boss,Quest,Respawn,Arena,Combo,Dungeon,Power-Up,High Score,Joystick,Raid,Checkpoint,Loot,Victory,Player,Overdrive,Portal'],
    docu: ['Curious,Hidden,Vast,Quiet,Ancient,Natural,Untold,Distant,Patient,Living,Deep,Open,Simple,Wandering,Early,Northern', 'Discovery,Archive,Field Notes,Expedition,Wilderness,River,Origins,Observation,Landscape,Migration,Story,Question,Habitat,Coast,Timeline,Forest'],
    podcast: ['Unedited,Off-Camera,Closed-Door,Forbidden,Bitter,First,Last,Quiet,Loaded,Burning,Untold,Sealed,Leaked,Uneasy,Fearless,Painful,Buried,Sudden,Midnight,Open,Broken,Secret,Shocking,Naked', 'Verdict,Witness,Tape,Statement,Silence,Conversation,Admission,Promise,Turning Point,Fortune,Reckoning,Revelation,Episode,Testimony,Obsession,Rumour,Empire,Breakdown,Motive,Lesson,Red Light,Microphone,Scandal,Proof'],
    kids: ['Giggly,Tiny,Bouncy,Jolly,Wiggly,Rainbow,Silly,Hoppy,Sunny,Bubble,Cheeky,Fuzzy,Sticky,Dancing,Happy,Goofy', 'Dinosaur,Puddle,Monkey,Cupcake,Balloon,Kitten,Robot,Playground,Pancake,Teddy,Marbles,Duckling,Crayons,Trampoline,Banana,Treehouse'],
  };
  for (const k in more) if (N[k]) add(N[k], more[k][0], more[k][1]);
})();

// The channels the collector follows (scripts/collect.js, docs/adr/0005). This list is the quality control: everything
// a channel publishes can end up on the site, so a channel gets in only when we would recommend all of it.
// Remove a line and its videos leave the site at the collector's next run.
//   key     never changes once it is used: the collector keeps its place in the channel under this name
//   group   the kind of video. Each group has its own schedule (.github/workflows/grow-<group>.yml) and its own room
//   topics  extra search words for every video of the channel
//   skip    a weak series of this channel, by title (optional). Trailers, Q&As and the like are left out for all: src/quality.js
//   offHome what is for people who already use the software or know the film: `true` for the whole channel, or by title.
//           It stays in /latest, in search and under "Watch next", but not on the home page (docs/adr/0006, decision 7)
//   movedTo the key of the same channel at its new address: a video that both have is shown from there
//   channel its name on a PeerTube server or its id on YouTube. For media.ccc.de: which conferences, by their short name there. Next
//           year's edition fits too
//   page    where the source has a page of its own for each video: the start of that address (optional)
//   length  YouTube only: which of its older videos to look for, 'long' (over 20 minutes, the default) or 'medium' (4 to 20)

const LINUX_HELP = /\b(linux|debian|ubuntu|fedora|red hat|pop!_os|distros?|grapheneos|qemu|kvm|(from|in|using) the terminal|commands?)\b/i;

export const GROUPS = { documentaries: 'Documentaries', science: 'Science and ideas', technology: 'Technology', films: 'Short films', music: 'Music', making: 'How things are made' };
// What the page of one group can be narrowed to, and in which other order it can be shown (docs/adr/0020). isAbout() in
// src/subjects.js says which videos are about it.
export const NARROWER = { technology: { ai: 'AI', agents: 'AI agents', mcp: 'MCP', rag: 'RAG and search' } };

// YouTube channels are named by their id, which stays the same when a channel renames itself. Each was looked up by hand.
export const FEEDS = [
  { key: 'dw-documentary', group: 'documentaries', type: 'youtube', channel: 'UCW39zufHfsuGgpLviKh297Q', topics: 'documentary society' },
  { key: 'arte-documentary', group: 'documentaries', type: 'youtube', channel: 'UCVogAsASqbceBmQMi1WA39g', topics: 'documentary culture society' },
  { key: 'frontline', group: 'documentaries', type: 'youtube', channel: 'UC3ScyryU9Oy9Wse3a8OAmYQ', topics: 'documentary investigation politics' },
  { key: 'nova', group: 'documentaries', type: 'youtube', channel: 'UCjHz5SVHeMT0AViCYZvsGDA', topics: 'documentary science' },
  { key: 'free-documentary', group: 'documentaries', type: 'youtube', channel: 'UCijcd0GR0fkxCAZwkiuWqtQ', topics: 'documentary' },
  { key: 'free-documentary-nature', group: 'documentaries', type: 'youtube', channel: 'UCQtW2oz8ec8pHjjxawujNjg', topics: 'documentary nature animals' },
  { key: 'free-documentary-history', group: 'documentaries', type: 'youtube', channel: 'UCsgPO6cNV0wBG-Og3bUZoFA', topics: 'documentary history' },
  { key: 'timeline', group: 'documentaries', type: 'youtube', channel: 'UC88lvyJe7aHZmcvzvubDFRg', topics: 'documentary history' },
  { key: 'real-stories', group: 'documentaries', type: 'youtube', channel: 'UCu4XcDBdnZkV6-5z2f16M0g', topics: 'documentary people society' },
  { key: 'bbc-earth', group: 'documentaries', type: 'youtube', channel: 'UCwmZiChSryoWQCZMIQezgTg', topics: 'documentary nature animals', length: 'medium' },
  { key: 'aeon-video', group: 'documentaries', type: 'youtube', channel: 'UC88WrCBH7BJi1je9q5AMf4Q', topics: 'documentary philosophy art culture', length: 'medium' },
  { key: 'vpro-documentary', group: 'documentaries', type: 'peertube', host: 'peertube.beeldengeluid.nl', channel: 'vpro_documentary', topics: 'documentary society city travel' },
  // Documentaries that NASA made, in the public domain. Not the maker's own channel, and why that is fine here: docs/adr/0012.
  { key: 'nasa-films', group: 'documentaries', type: 'peertube', host: 'fedi.video', channel: 'space', topics: 'documentary space history science technology' },

  { key: 'pbs-eons', group: 'science', type: 'youtube', channel: 'UCzR-rom72PHN9Zg7RML9EbA', topics: 'science nature history dinosaurs', length: 'medium' },
  { key: 'pbs-space-time', group: 'science', type: 'youtube', channel: 'UC7_gcs09iThXybpVgjHZ_7g', topics: 'science space physics', length: 'medium' },
  { key: 'kurzgesagt', group: 'science', type: 'youtube', channel: 'UCsXVk37bltHxD1rDPwtNM8Q', topics: 'science animation space', length: 'medium' },
  { key: 'veritasium', group: 'science', type: 'youtube', channel: 'UCHnyfMqiRRG1u-2MsSQLbXA', topics: 'science education technology', length: 'medium' },
  { key: 'mind-of-the-universe', group: 'science', type: 'peertube', host: 'peertube.beeldengeluid.nl', channel: 'themindoftheuniverse', topics: 'science space physics biology documentary interview' },
  { key: 'oh-the-urbanity', group: 'science', type: 'peertube', host: 'video.canadiancivil.com', channel: 'urbanism', topics: 'city travel society' },
  { key: 'shifter', group: 'science', type: 'peertube', host: 'video.canadiancivil.com', channel: 'shifter_cycling', topics: 'city travel society cycling', offHome: /\b(gifts?|buy(ing)?|choosing|mirrors?|sweat)\b/i },
  { key: 'premodernist', group: 'science', type: 'peertube', host: 'tube.kockatoo.org', channel: 'premodernist_history', topics: 'history society education' },
  { key: 'vecinos', group: 'science', type: 'peertube', host: 'tilvids.com', channel: 'vecinoshistory_channel', topics: 'history society culture education' },
  { key: 'ted-ed', group: 'science', type: 'youtube', channel: 'UCsooa4yRKGN_zEE8iknghZA', topics: 'science education history animation', length: 'medium' },
  { key: 'royal-institution', group: 'science', type: 'youtube', channel: 'UCYeF244yNGuFefuFKqxIAXw', topics: 'science talk lecture physics' },
  { key: 'smarter-every-day', group: 'science', type: 'youtube', channel: 'UC6107grRI4m0o2-emgoDnAA', topics: 'science engineering technology' },
  { key: '3blue1brown', group: 'science', type: 'youtube', channel: 'UCYO_jab_esuFRV4b17AJtAw', topics: 'mathematics science education animation' },
  { key: 'numberphile', group: 'science', type: 'youtube', channel: 'UCoxcjq-8xIDTYp3uz647V5A', topics: 'mathematics science education', length: 'medium' },
  { key: 'great-art-explained', group: 'science', type: 'youtube', channel: 'UCePDFpCr78_qmVtpoB1Axaw', topics: 'art history painting education', length: 'medium' },

  { key: 'linux-experiment', group: 'technology', type: 'peertube', host: 'tilvids.com', channel: 'thelinuxexperiment_channel', topics: 'technology linux software news', skip: /\bnews$/i, offHome: true },
  // Veronica moved from the second address to the first; the older videos are still at the second.
  { key: 'veronica-explains-makertube', group: 'technology', type: 'peertube', host: 'makertube.net', channel: 'veronicaexplains', topics: 'technology linux computers history', offHome: LINUX_HELP },
  { key: 'veronica-explains', movedTo: 'veronica-explains-makertube', group: 'technology', type: 'peertube', host: 'tilvids.com', channel: 'veronicaexplains_channel', topics: 'technology linux computers history', offHome: LINUX_HELP },
  // Talks from media.ccc.de, one line for each conference (docs/adr/0021).
  { key: 'ccc-congress', group: 'technology', type: 'ccc', channel: /^\d\dc3$/, topics: 'security hacking technology society' },
  { key: 'ccc-emf', group: 'technology', type: 'ccc', channel: /^emf\d{4}$/, topics: 'hacking making technology science' },
  { key: 'ccc-owasp', group: 'technology', type: 'ccc', channel: /^god\d{4}$/, topics: 'security software technology', offHome: true },
  { key: 'ccc-qubes', group: 'technology', type: 'ccc', channel: /^qubesos\d\d$/, topics: 'security linux software technology', offHome: true },
  { key: 'ccc-asg', group: 'technology', type: 'ccc', channel: /^asg\d{4}$/, topics: 'linux software technology', offHome: true },
  { key: 'ccc-kde', group: 'technology', type: 'ccc', channel: /^kde\d{4}$/, topics: 'linux software technology', offHome: true },
  // Talks about building with AI, from the list that the organiser publishes (docs/adr/0022). Without this line all of them leave.
  { key: 'ai-engineer', group: 'technology', type: 'ai-engineer', channel: 'aidotengineer', topics: 'ai technology', offHome: true, page: 'https://ai.engineer/talks/' },

  { key: 'blender-open-movies', group: 'films', type: 'peertube', host: 'video.blender.org', channel: 'blender_open_movies', topics: 'animation film art making', offHome: /\bmaking[ -]of\b|\b60fps\b/i },
  { key: 'omeleto', group: 'films', type: 'youtube', channel: 'UCTMt7iMWa7jy0fNXIktwyLA', topics: 'short film drama', length: 'medium' },
  { key: 'dust', group: 'films', type: 'youtube', channel: 'UC7sDT8jZ76VLV1u__krUutA', topics: 'short film science fiction', length: 'medium' },
  { key: 'short-of-the-week', group: 'films', type: 'youtube', channel: 'UCyp-EzJrdTOd9uNPvmdst-w', topics: 'short film animation drama', length: 'medium' },

  { key: 'npr-music', group: 'music', type: 'youtube', channel: 'UC4eYXhJI4-7wSWc8UNRwD4A', topics: 'music live concert', length: 'medium' },
  // KEXP puts up every song on its own as well: only the whole session is for us.
  { key: 'kexp', group: 'music', type: 'youtube', channel: 'UC3I2GFN_F8WudD_2jUZbojA', topics: 'music live concert', skip: /^(?!.*full performance)/i },
  { key: 'cercle', group: 'music', type: 'youtube', channel: 'UCPKT_csvP72boVX0XrMtagQ', topics: 'music live concert electronic travel' },
  // NHAM also publishes music videos, talks and samples of albums: only live music is for us.
  { key: 'nham', group: 'music', type: 'peertube', host: 'spectra.video', channel: 'nham_official', topics: 'music live concert', skip: /^(?!.*(\bin concert\b|nhamfest|\blive\b|knobilive))/i },
  { key: 'graham-dunning', group: 'music', type: 'peertube', host: 'makertube.net', channel: 'dunningmakes', topics: 'music electronic making craft', skip: /\bphd\b/i },

  { key: 'ancient', group: 'making', type: 'peertube', host: 'makertube.net', channel: 'ancient', topics: 'technology craft science making' },
  { key: 'belgian-diecast', group: 'making', type: 'peertube', host: 'makertube.net', channel: 'belgian_diecast_restorations', topics: 'craft making restoration cars' },
  { key: 'blender-studio', group: 'making', type: 'peertube', host: 'video.blender.org', channel: 'blender_studio', topics: 'animation film art making', skip: /\b(studio|production) log\b/i, offHome: true },
  { key: 'practical-engineering', group: 'making', type: 'youtube', channel: 'UCMOqf8ab-42UUQIdVoKwjlQ', topics: 'engineering technology construction', length: 'medium' },
  { key: 'real-engineering', group: 'making', type: 'youtube', channel: 'UCR1IuLEqb6UEA_zQ81kwXfg', topics: 'engineering technology history', length: 'medium' },
  { key: 'primitive-technology', group: 'making', type: 'youtube', channel: 'UCAL3JXZSzSm8AlZyD3nQdBA', topics: 'craft nature building technology', length: 'medium' },
  { key: 'stuff-made-here', group: 'making', type: 'youtube', channel: 'UCj1VqrHhDte54oLgPG4xpuQ', topics: 'engineering technology craft' },
  { key: 'the-b1m', group: 'making', type: 'youtube', channel: 'UC6n8I1UDTKP1IWjQMg6_TwA', topics: 'construction architecture engineering city', length: 'medium' },
];

const BY_KEY = new Map(FEEDS.map((f) => [f.key, f]));
export const groupOf = (key) => BY_KEY.get(key)?.group ?? null;
// One channel at two addresses is one channel.
export const channelOf = (v) => BY_KEY.get(v.feed)?.movedTo ?? v.feed ?? `${v.host}|${v.channel}`;
// Where a video's place among the most popular ones was counted: a channel, or all of media.ccc.de. Views on two sites do not compare.
export const laneOf = (v) => (BY_KEY.get(v.feed)?.type === 'ccc' ? 'ccc' : channelOf(v));
// The page about one video on the site of its organiser: { url, name }, or null.
export const talkPage = (feed, slug) => {
  const start = BY_KEY.get(feed)?.page;
  return start && typeof slug === 'string' && /^[\w-]{1,200}$/.test(slug) ? { url: start + slug, name: new URL(start).hostname } : null;
};

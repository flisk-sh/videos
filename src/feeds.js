// The channels the collector follows (scripts/collect.js, docs/adr/0005). This list is the quality control: everything
// a channel publishes can end up on the site, so a channel gets in only when we would recommend all of it.
// Remove a line and its videos leave the site at the collector's next run.
//   key     never changes once it is used: the collector keeps its place in the channel under this name
//   topics  extra search words for every video of the channel
//   skip    a weak series of this channel, by title (optional). Trailers, Q&As and the like are left out for all: src/quality.js
//   length  YouTube only: which of its older videos to look for, 'long' (over 20 minutes, the default) or 'medium' (4 to 20)

// YouTube channels are named by their id, which stays the same when a channel renames itself. Each was looked up by hand.
export const FEEDS = [
  { key: 'dw-documentary', type: 'youtube', channel: 'UCW39zufHfsuGgpLviKh297Q', topics: 'documentary society' },
  { key: 'arte-documentary', type: 'youtube', channel: 'UCVogAsASqbceBmQMi1WA39g', topics: 'documentary culture society' },
  { key: 'frontline', type: 'youtube', channel: 'UC3ScyryU9Oy9Wse3a8OAmYQ', topics: 'documentary investigation politics' },
  { key: 'nova', type: 'youtube', channel: 'UCjHz5SVHeMT0AViCYZvsGDA', topics: 'documentary science' },
  { key: 'free-documentary', type: 'youtube', channel: 'UCijcd0GR0fkxCAZwkiuWqtQ', topics: 'documentary' },
  { key: 'free-documentary-nature', type: 'youtube', channel: 'UCQtW2oz8ec8pHjjxawujNjg', topics: 'documentary nature animals' },
  { key: 'free-documentary-history', type: 'youtube', channel: 'UCsgPO6cNV0wBG-Og3bUZoFA', topics: 'documentary history' },
  { key: 'timeline', type: 'youtube', channel: 'UC88lvyJe7aHZmcvzvubDFRg', topics: 'documentary history' },
  { key: 'real-stories', type: 'youtube', channel: 'UCu4XcDBdnZkV6-5z2f16M0g', topics: 'documentary people society' },
  { key: 'bbc-earth', type: 'youtube', channel: 'UCwmZiChSryoWQCZMIQezgTg', topics: 'documentary nature animals', length: 'medium' },
  { key: 'aeon-video', type: 'youtube', channel: 'UC88WrCBH7BJi1je9q5AMf4Q', topics: 'documentary philosophy art culture', length: 'medium' },
  { key: 'pbs-eons', type: 'youtube', channel: 'UCzR-rom72PHN9Zg7RML9EbA', topics: 'science nature history dinosaurs', length: 'medium' },
  { key: 'pbs-space-time', type: 'youtube', channel: 'UC7_gcs09iThXybpVgjHZ_7g', topics: 'science space physics', length: 'medium' },
  { key: 'kurzgesagt', type: 'youtube', channel: 'UCsXVk37bltHxD1rDPwtNM8Q', topics: 'science animation space', length: 'medium' },
  { key: 'veritasium', type: 'youtube', channel: 'UCHnyfMqiRRG1u-2MsSQLbXA', topics: 'science education technology', length: 'medium' },
  { key: 'mind-of-the-universe', type: 'peertube', host: 'peertube.beeldengeluid.nl', channel: 'themindoftheuniverse', topics: 'science space physics biology documentary interview' },
  { key: 'vpro-documentary', type: 'peertube', host: 'peertube.beeldengeluid.nl', channel: 'vpro_documentary', topics: 'documentary society city travel' },
  { key: 'blender-open-movies', type: 'peertube', host: 'video.blender.org', channel: 'blender_open_movies', topics: 'animation film art making' },
  { key: 'blender-studio', type: 'peertube', host: 'video.blender.org', channel: 'blender_studio', topics: 'animation film art making', skip: /\b(studio|production) log\b/i },
  { key: 'linux-experiment', type: 'peertube', host: 'tilvids.com', channel: 'thelinuxexperiment_channel', topics: 'technology linux software news', skip: /\bnews$/i },
  { key: 'veronica-explains', type: 'peertube', host: 'tilvids.com', channel: 'veronicaexplains_channel', topics: 'technology linux computers history' },
];

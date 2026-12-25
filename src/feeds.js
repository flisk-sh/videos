// The channels the collector follows (scripts/collect.js, docs/adr/0005). This list is the quality control: everything
// a channel publishes can end up on the site, so a channel gets in only when we would recommend all of it.
// Remove a line and its videos leave the site at the collector's next run.
//   key     never changes once it is used: the collector keeps its place in the channel under this name
//   topics  extra search words for every video of the channel
//   skip    titles that are not worth a card (optional)
// What a channel publishes next to its films.
const PROMO = /\b(teaser|trailer|preview|promo|coming soon)\b/i;

// YouTube channels are named by their id, which stays the same when a channel renames itself. Each was looked up by hand.
export const FEEDS = [
  { key: 'dw-documentary', type: 'youtube', channel: 'UCW39zufHfsuGgpLviKh297Q', topics: 'documentary society' },
  { key: 'arte-documentary', type: 'youtube', channel: 'UCVogAsASqbceBmQMi1WA39g', topics: 'documentary culture society' },
  { key: 'frontline', type: 'youtube', channel: 'UC3ScyryU9Oy9Wse3a8OAmYQ', topics: 'documentary investigation politics', skip: PROMO },
  { key: 'nova', type: 'youtube', channel: 'UCjHz5SVHeMT0AViCYZvsGDA', topics: 'documentary science', skip: PROMO },
  { key: 'free-documentary', type: 'youtube', channel: 'UCijcd0GR0fkxCAZwkiuWqtQ', topics: 'documentary', skip: PROMO },
  { key: 'free-documentary-nature', type: 'youtube', channel: 'UCQtW2oz8ec8pHjjxawujNjg', topics: 'documentary nature animals', skip: PROMO },
  { key: 'free-documentary-history', type: 'youtube', channel: 'UCsgPO6cNV0wBG-Og3bUZoFA', topics: 'documentary history', skip: PROMO },
  { key: 'timeline', type: 'youtube', channel: 'UC88lvyJe7aHZmcvzvubDFRg', topics: 'documentary history', skip: PROMO },
  { key: 'real-stories', type: 'youtube', channel: 'UCu4XcDBdnZkV6-5z2f16M0g', topics: 'documentary people society', skip: PROMO },
  { key: 'bbc-earth', type: 'youtube', channel: 'UCwmZiChSryoWQCZMIQezgTg', topics: 'documentary nature animals', skip: PROMO },
  { key: 'aeon-video', type: 'youtube', channel: 'UC88WrCBH7BJi1je9q5AMf4Q', topics: 'documentary philosophy art culture' },
  { key: 'pbs-eons', type: 'youtube', channel: 'UCzR-rom72PHN9Zg7RML9EbA', topics: 'science nature history dinosaurs' },
  { key: 'pbs-space-time', type: 'youtube', channel: 'UC7_gcs09iThXybpVgjHZ_7g', topics: 'science space physics' },
  { key: 'kurzgesagt', type: 'youtube', channel: 'UCsXVk37bltHxD1rDPwtNM8Q', topics: 'science animation space' },
  { key: 'veritasium', type: 'youtube', channel: 'UCHnyfMqiRRG1u-2MsSQLbXA', topics: 'science education technology' },
  { key: 'mind-of-the-universe', type: 'peertube', host: 'peertube.beeldengeluid.nl', channel: 'themindoftheuniverse', topics: 'science space physics biology documentary interview' },
  { key: 'vpro-documentary', type: 'peertube', host: 'peertube.beeldengeluid.nl', channel: 'vpro_documentary', topics: 'documentary society city travel' },
  { key: 'blender-open-movies', type: 'peertube', host: 'video.blender.org', channel: 'blender_open_movies', topics: 'animation film art making', skip: /teaser|trailer/i },
  { key: 'blender-studio', type: 'peertube', host: 'video.blender.org', channel: 'blender_studio', topics: 'animation film art making' },
  { key: 'transport-evolved', type: 'peertube', host: 'peertube.tv', channel: 'transport_evolved_main', topics: 'technology cars electric transport', skip: /unboxing/i },
  { key: 'linux-experiment', type: 'peertube', host: 'tilvids.com', channel: 'thelinuxexperiment_channel', topics: 'technology linux software news' },
  { key: 'veronica-explains', type: 'peertube', host: 'tilvids.com', channel: 'veronicaexplains_channel', topics: 'technology linux computers history' },
  { key: 'free-software-foundation', type: 'peertube', host: 'framatube.org', channel: 'fsf_channel', topics: 'technology software freedom talk' },
];

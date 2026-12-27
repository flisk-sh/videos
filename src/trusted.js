// The places whose videos the live search shows and the watch page plays (docs/adr/0026): the PeerTube servers of the channels
// we follow, and a few collections of the Internet Archive. Before you add a place, look at what it publishes
// and who may upload there.
import { FEEDS } from './feeds.js';

export const PEERTUBE_HOSTS = [...new Set(FEEDS.filter((f) => f.type === 'peertube').map((f) => f.host))];
export const isTrustedHost = (host) => PEERTUBE_HOSTS.includes(host);

export const ARCHIVE_COLLECTIONS = ['prelinger', 'nasa', 'academic_films', 'us_government_films', 'avgeeks'];
// For a query of the Archive: in one of them, and not one that the Archive itself shows without a picture or further down.
export const ARCHIVE_ONLY = ` AND collection:(${ARCHIVE_COLLECTIONS.join(' OR ')}) AND NOT collection:(no-preview OR deemphasize)`;

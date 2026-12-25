// public/opensearch.xml lets a browser (Dia, Chrome, Edge, Firefox) add the site as a search engine. This tag on the pages
// advertises it. It is relative; the addresses in the file are those of videos.flisk.si, also on a local copy.
export const OPENSEARCH_TYPE = 'application/opensearchdescription+xml';
export const SEARCH_LINK = `<link rel="search" type="${OPENSEARCH_TYPE}" title="flisk videos" href="/opensearch.xml">`;

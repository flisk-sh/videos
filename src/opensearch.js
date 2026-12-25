// The OpenSearch descriptor of videos.flisk.si: lets a browser (Dia, Chrome, Edge, Firefox) add the site as a
// search engine with one click. Served at /opensearch.xml and advertised by a <link rel="search"> tag on the home
// and result pages.
export const OPENSEARCH_TYPE = 'application/opensearchdescription+xml';

export const openSearchXml = (origin) => {
  const base = String(origin).replace(/\/$/, '');
  return `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/" xmlns:moz="http://www.mozilla.org/2006/browser/search/">
  <ShortName>flisk videos</ShortName>
  <Description>Search open video sources (PeerTube and the Internet Archive) and watch the result. Free, no sign-in, no tracking ads.</Description>
  <Tags>videos video peertube archive watch flisk</Tags>
  <InputEncoding>UTF-8</InputEncoding>
  <Image width="16" height="16" type="image/png">${base}/icon-16.png</Image>
  <Url type="text/html" method="get" template="${base}/?q={searchTerms}"/>
  <moz:SearchForm>${base}/</moz:SearchForm>
</OpenSearchDescription>
`;
};

// Relative, so it works on whatever origin serves the page (videos.flisk.si, or a local dev server).
export const SEARCH_LINK = `<link rel="search" type="${OPENSEARCH_TYPE}" title="flisk videos" href="/opensearch.xml">`;

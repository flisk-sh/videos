// What one video is about (docs/adr/0017). A channel's topics say what the channel is about, so every video of it had the same
// ones. Here the words of the video itself decide, from a fixed list of two levels: "space/moon" is part of "space".
// Nothing here makes a request, and no word of a visitor is ever used.
export const SUBJECTS = {
  space: { label: 'Space', parts: { moon: ['The Moon', 'moon lunar apollo artemis'], planets: ['Planets and life out there', 'mars planet planets planetary exoplanet exoplanets asteroid asteroids astronomer'], flight: ['Space flight', 'shuttle spacewalk spacewalks spacecraft astronaut astronauts colonizing splashdown'] } },
  art: { label: 'Art and film', parts: { animation: ['Animation', 'animation movie painterly'], painting: ['Painting and design', 'art paintings advertising brushstroke'], fiction: ['Fiction', 'fiction folklore'], comedy: ['Comedy', 'comedy'] } },
  computers: { label: 'Computers', parts: { linux: ['Linux', 'linux debian distro distros ubuntu mint qemu kvm wayland pop!_os trindleos foss'], retro: ['Old computers', 'amiga commodore vintage imac 90s aim'], 'open-web': ['The open web', 'mastodon peertube pixelfed rss firefox internet podcasting nextcloud guestbooks self-hosted'], privacy: ['Privacy', 'privacy grapheneos'], agents: ['AI agents', 'agentic ai-agents'], mcp: ['MCP, the Model Context Protocol', 'mcp'], rag: ['RAG and search', 'rag graphrag retrieval embeddings'], ai: ['Artificial intelligence', 'ai llm llms chatgpt intelligent artificial-intelligence'], blender: ['3D and Blender', 'blender vfx 3d procedural'] } },
  cities: { label: 'Cities', parts: { cycling: ['Cycling', 'bike bikes e-bikes cyclists cycling'], streets: ['Streets and suburbs', 'suburbs suburb sprawl anti-car streets speed-cameras lane'], places: ['Life in a city', 'city gurgaon metropolis johannesburg'] } },
  history: { label: 'History', parts: { 'middle-ages': ['The Middle Ages', 'medieval mongol'], americas: ['The Americas', '1776 panama lima brazil electoral'], people: ['People and their past', 'history archive'] } },
  science: { label: 'Science', parts: { physics: ['Physics', 'physicist physics quantum'], chemistry: ['Chemistry', 'chemist chemistry biochemist'], life: ['Living things', 'biology dna geneticist'], mind: ['The mind', 'mind psychologist cognitive'], maths: ['Mathematics', 'math mathematician mathematics'], earth: ['The Earth', 'geophysicist glaciers volcano'] } },
  nature: { label: 'Nature', parts: { animals: ['Animals', 'animals birds bear puffling'], sea: ['The sea', 'sea ocean'], wild: ['Wild places', 'nature environment climate'] } },
  music: { label: 'Music', parts: { concerts: ['Concerts', 'concert live nhamfest26'], instruments: ['Strange instruments', 'organ turntable banjo zither gramophone mics instrument instruments orchestra'], electronic: ['Electronic music', 'techno remixing remix'], jazz: ['Jazz', 'jazz'], dance: ['Dance', 'dance cha-cha'] } },
  making: { label: 'Making things', parts: { restoration: ['Restoring toys', 'restoration diecast matchbox corgi dinky'], inventions: ['Inventions', 'display displays projection mechanical optical build upcycling'], repair: ['Repair', 'repair fix'], craft: ['Craft', 'craft watchmaker'] } },
  life: { label: 'People', parts: { family: ['Family', 'family tradition'], school: ['School', 'education school'], food: ['Food', 'cooking food fish'], sport: ['Sport', 'sport basketball'], travel: ['Travel', 'travel adventure'], society: ['Society', 'society'] } },
};

const wordsOf = (s) => ` ${String(s ?? '').toLowerCase().replace(/[’']s\b/g, '').replace(/[^\p{L}\p{N}!_-]+/gu, ' ').trim()} `;
const RULES = Object.entries(SUBJECTS).flatMap(([top, { parts }]) => Object.entries(parts).map(([part, [, words]]) => ({ id: `${top}/${part}`, words: words.split(' ').map((w) => ` ${w} `) })));
const found = (text) => RULES.map(({ id, words }) => ({ id, n: words.filter((w) => text.includes(w)).length })).filter((r) => r.n).sort((a, b) => b.n - a.n).map((r) => r.id);

// What a channel's topics mean in general. "documentary" and "film" say how a video is made, so they are no subject.
const GENERAL = { science: 'science', space: 'space', technology: 'computers', engineering: 'making', making: 'making', construction: 'making', drama: 'art', music: 'music', culture: 'life' };

const MOST = 3;
// The subjects of one video, the closest first. `own`: its topics were written for this video (src/picks.js) and not for its channel.
// The title decides. The description is read only when the title says nothing, because channels end theirs with links and thanks.
// When both say nothing the channel speaks, and then only in general: "science".
export function subjectsOf({ title, text = '', topics = '', own = false }) {
  const said = own ? [...found(wordsOf(topics)), ...found(wordsOf(title))] : (found(wordsOf(title)).length ? found(wordsOf(title)) : found(wordsOf(text)));
  if (said.length) return [...new Set(said)].slice(0, MOST);
  // Only the first one: a channel about science that also mentions space did not make every film about space.
  const general = topics.split(' ').map((t) => GENERAL[t] ?? found(wordsOf(t))[0]?.split('/')[0]).find(Boolean);
  return general ? [general] : [];
}

// "space/moon" -> "Space: The Moon"
export const subjectLabel = (id) => {
  const [top, part] = id.split('/');
  return part ? `${SUBJECTS[top].label}: ${SUBJECTS[top].parts[part][0]}` : SUBJECTS[top].label;
};

// The narrower pages of Technology (NARROWER in src/feeds.js, docs/adr/0020). A video is on one when its own title says so, or
// when its organiser filed it there: then its topics have the name of the page. What a description mentions does not count.
const IN_TITLE = {
  ai: /\b(ai|llms?|gen-?ai|gpt|chatgpt|artificial intelligence|machine learning|deep learning|neural net(work)?s?|language models?)\b/i,
  agents: /\b(agentic|(ai|llm|coding|multi)[- ]agents?)\b/i,
  mcp: /\b(mcp|model context protocol)\b/i,
  rag: /\b(RAG|GraphRAG|[Rr]etrieval|[Ee]mbeddings|[Vv]ector ([Ss]earch|[Dd]atabases?))\b/,
};
export const isAbout = (v, part) =>
  v.topics.split(' ').includes(part) || IN_TITLE[part].test(v.title) || (part === 'ai' && ['agents', 'mcp', 'rag'].some((p) => isAbout(v, p)));

// The documentaries we picked by hand: every one was looked up at its source, is complete (not a trailer) and is embedded with the
// owner's own player. Why these sources and rules: docs/adr/0001 and 0002. How to add or retire one: docs/adr/0002.
// `thumb` is the image name that Vimeo's oEmbed answer gave; `topics` are extra search words; `published` is the upload date.
// No request is made for any of this: the home rows, the search and the watch page read this file.
export const PICK_ROWS = [
  {
    key: 'new',
    title: 'New documentaries',
    note: 'recent releases, newest first',
    films: [
      { id: "1253616377", title: "I Think About Birds", channel: "Johanna Gustin", duration: 763, published: "2026-12-08", thumb: "2235214844-032328c366c1601cd1351787eebe4e9965102733df2578189443c148f2efeddd", topics: "internet technology society", badge: "Vimeo Best of 2026", text: "A desktop documentary about an obsession with toxic online dating coaches, and the fear of loneliness underneath it." },
      { id: "1251800528", title: "Listen", channel: "The New York Times Op-Docs", duration: 883, published: "2026-12-01", thumb: "2234095335-69b8e7a83ff118807dac704648ca0dd3768c347c65e09a49c67dcf730bc4f773", topics: "nature sound science", badge: "Vimeo Staff Pick", text: "A film for the ears: what happens when we stop looking at the world and start hearing it." },
      { id: "1249436870", title: "Ramón Who Speaks to Ghosts", channel: "Shervin Kermani", duration: 454, published: "2026-11-23", thumb: "2230203672-55ae7cae93faf407f4014ba0bcd31160534b1beff96b7f8417d25218c3c61266", topics: "nature volcano travel sound", badge: "Vimeo Best of 2026", text: "After a volcanic eruption, Ramón walks the island of La Palma with his microphone, looking for ghosts." },
      { id: "1247032682", title: "Gold Man", channel: "Aeon Video", duration: 828, published: "2026-11-15", thumb: "2230233155-b8da8948dcbf3a8cfd73b2eceeb243549b83bb377f9c126bfdb191e193a80b70", topics: "society india", text: "Staying gold is a blessing and a burden for a local celebrity in India. Directed by Rishi Chandna." },
      { id: "1242476309", title: "Stalin Boys", channel: "The New York Times Op-Docs", duration: 1283, published: "2026-11-02", thumb: "2220842278-a14ceea2fde6503383a9b7090be52d6372f5fa13e012038a90658e87c40cbc6a", topics: "history education school", badge: "Vimeo Best of 2026", text: "Four middle school boys in a Texas border town write a play about Joseph Stalin for the state history fair, and meet their own ideas about power." },
      { id: "1222710784", title: "The Spectacle", channel: "The New Yorker", duration: 1200, published: "2026-08-31", thumb: "2195737884-366682f015b0a1a6a48c2f6b7920d11606cd77e8ee3fa76ccabbf8b0493b2647", topics: "travel technology society", text: "Yasmin van Dorp films beautiful destinations, and the crowds with phones who come to photograph them." },
      { id: "1221193332", title: "How the West Was Fun", channel: "Aeon Video", duration: 870, published: "2026-08-25", thumb: "2204256324-43ca16dfd1217a0454d9907925a5a395e98540714be3347b10a7a032edfe589f", topics: "history travel society", text: "Why people still love to step into the American West, real or not. Directed by Sue Ding and Sarah Garrahan." },
      { id: "1219984647", title: "Passersby", channel: "Aeon Video", duration: 1579, published: "2026-08-20", thumb: "2215707135-76f71e059f0c434e961b132f45a6d4fa374e4e20549f59a33df387784e8b1aba", topics: "city society travel", text: "A wide portrait of Los Angeles through the people on its streets. Directed by Sue Ding and Sarah Garrahan." },
      { id: "1214268491", title: "Mud Below, Sun Above", channel: "Aeon Video", duration: 932, published: "2026-07-30", thumb: "2185155187-2241f186e7ebb3cdb869dcdcfa37ac0d87c5c0af6b9363d9e05bdcd5869cd470", topics: "environment society vietnam", text: "Meet Bể, one of the older women who keep Vietnam's vital and overlooked recycling network going. Directed by Kate Villevoye." },
      { id: "1210884809", title: "I Won't Remain Alone", channel: "Aeon Video", duration: 900, published: "2026-07-17", thumb: "2209495794-ffa50e66700cbea7c8b5a02cbb46d949513f6903e82a4b0f21b44188644e3018", topics: "health family iran", text: "An Iranian couple look for the person who received their late son's heart. Directed by Yaser Talebi." },
      { id: "1201619028", title: "The Diffusion Pilot", channel: "Aeon Video", duration: 433, published: "2026-06-15", thumb: "2177841866-c479383dcb8ce6a2bbf28479db95bc91ea6f70ccbf14783827dc13f4b1806c0a", topics: "art technology ai animation", text: "An animator asks what making art means in the age of tireless AI, and takes some control back. Directed by Aurelijus Čiupas." },
      { id: "1147325999", title: "Sandcastles", channel: "Field of Vision", duration: 1034, published: "2025-12-17", thumb: "2097067891-90d8987eec6a153f8af211fe050691df5453a7dae6bda47cd555d2f1c5a6d489", topics: "environment history city", text: "Two Singapores: one that imports sand to grow, and a ghost town in Michigan that lies buried under it." },
    ],
  },
  {
    key: 'award',
    title: 'Award winners',
    note: 'Oscar winners, nominees and films of the year',
    films: [
      { id: "900225982", title: "The Last Repair Shop", channel: "Breakwater Studios", duration: 2398, published: "2024-01-05", thumb: "1784710820-4d9918c520213b1aa4bd194df1a73a1d2db276e6bca6aaf0d00d9391cd7f6a0d", topics: "music education craft", badge: "Oscar winner", text: "In a Los Angeles warehouse, a handful of craftspeople keep 80,000 school instruments playing, free for the children who use them." },
      { id: "580833148", title: "The Queen of Basketball", channel: "Breakwater Studios", duration: 1323, published: "2021-07-29", thumb: "1445908238-d4188bb3d3c93c86d6c2e91d095d28b426f3064511d3e0c0adeef7c4ef0d115c", topics: "sport history", badge: "Oscar winner", text: "Lucy Harris scored the first basket in women's Olympic history. Almost nobody knows her name." },
      { id: "1040249910", title: "Instruments of a Beating Heart", channel: "Ema Ryan Yamazaki", duration: 1402, published: "2024-12-17", thumb: "1962788341-984fb4e311787d1d8cc7e3deac2624364da17d1eefec191fd85ccca31b471fd6", topics: "music education japan", badge: "Oscar nominee", text: "First graders in a Tokyo school have one term to learn \"Ode to Joy\", and Ayame is determined to get a part." },
      { id: "1035399590", title: "Incident", channel: "The New Yorker", duration: 1802, published: "2024-12-02", thumb: "1956906995-cce350b5d38a4d46424dd4c21b27360cf79d53ec26b7c1c0d0dc170d78aa0166", topics: "history justice society", badge: "Oscar nominee", text: "A Chicago police shooting rebuilt only from surveillance and body-camera footage. Contains real violence. Directed by Bill Morrison." },
      { id: "772595268", title: "Stranger at the Gate", channel: "The New Yorker", duration: 1813, published: "2022-11-18", thumb: "1550362740-15bb7f1fa40eec5343bd79f2497b369c0057a88a5fb147273e1d0de0e2c8cb76", topics: "society religion", badge: "Oscar nominee", text: "A former Marine planned to attack a mosque in Indiana. Then he met the people inside." },
      { id: "504381953", title: "Do Not Split", channel: "Field of Vision", duration: 2138, published: "2021-01-25", thumb: "1059345867-bc63d21388fe86ac2d3a9ef0dfc488456fa6f37574f78fa139d10bd6fee2dcb5", topics: "history politics hong kong", badge: "Oscar nominee", text: "Inside the Hong Kong protests of 2019 and 2020, filmed from the middle of the crowd. Directed by Anders Hammer." },
      { id: "380740144", title: "Walk, Run, Cha-Cha", channel: "The New York Times Op-Docs", duration: 1224, published: "2019-12-20", thumb: "841227795-029a9d04de34d9798f49c0963482a07421097a04cd52d0385802d7b8fa01933f", topics: "dance music history", badge: "Oscar nominee", text: "Paul and Millie Cao found each other again in California after the Vietnam War. Forty years on, they do it once more on the dance floor." },
      { id: "185717440", title: "4.1 Miles", channel: "The New York Times Op-Docs", duration: 1280, published: "2016-10-05", thumb: "595558390-0d1ae53be2ae93570c05d728ed699065b09c8a88d4c5ead517414685f1b59dca", topics: "history sea society", badge: "Oscar nominee", text: "A coast guard captain on a small Greek island is suddenly responsible for saving thousands of people from the sea." },
      { id: "237489146", title: "A Night at the Garden", channel: "Field of Vision", duration: 426, published: "2017-10-09", thumb: "754733957-6bf4c71bc9b570ea62789981410f676ea2d5cc13b10d54ee11cf03bb1efe858e", topics: "history politics archive", badge: "Oscar nominee", text: "New York, 1939: 20,000 Americans rally for Nazism in Madison Square Garden. Made entirely from footage shot that night." },
      { id: "1070109559", title: "The Final Copy of Ilon Specht", channel: "Breakwater Studios", duration: 1055, published: "2025-03-27", thumb: "1999020481-6fa34f2de7fbd6f200cf146cab35da509f090e89d05bbf4fd22b52506bdb4eae", topics: "history advertising art", badge: "Vimeo Best of 2025", text: "The woman who wrote \"Because I'm Worth It\" tells, at the end of her life, how four words changed advertising. Made with L'Oréal Paris." },
    ],
  },
  {
    key: 'nature',
    title: 'Nature and science',
    note: 'the planet, up close',
    films: [
      { id: "1139666352", title: "Arctic Alchemy", channel: "Wild Confluence", duration: 1740, published: "2025-11-22", thumb: "2114781939-bd57ae5838b670e9156696b1bd0efa4e16a4da30c11a7e2ade3ce0514efeaa43", topics: "nature science climate adventure travel", badge: "Vimeo Best of 2025", text: "Climate scientist and adventurer Roman Dial treks through Alaska to find out what is poisoning Arctic rivers." },
      { id: "781627907", title: "Nuisance Bear", channel: "The New Yorker", duration: 832, published: "2022-12-15", thumb: "1568920098-7ec87dd42e07b012ac5c35644862e533202c9b5df55390d8ed2f0fec8c580070", topics: "nature animals climate", text: "Polar bears on their old route meet tourists, wildlife officers and a small Canadian town, seen from the bears' side." },
      { id: "892389795", title: "Puffling", channel: "The New Yorker", duration: 1228, published: "2023-12-07", thumb: "1765516664-3dcc51c1eca887d3b6447bdb57537f94b4d42604d83d057ad200d9b5cb531742", topics: "nature animals iceland", text: "On a remote Icelandic island, teenagers trade late-night parties for rescuing lost young seabirds." },
      { id: "1048869506", title: "A Body Called Life", channel: "Spencer MacDonald", duration: 878, published: "2025-01-21", thumb: "1974575211-9033f0378a7144fcd40373ea9edbe4aeee3e47ad12d32dafb0fdefdfdc33f16b", topics: "nature science biology", text: "A solitary young man finds company, and a huge online audience, in the hidden world under his microscope." },
      { id: "258103110", title: "Being Hear", channel: "Aeon Video", duration: 584, published: "2018-03-01", thumb: "686196069-f42f188fecfb9449aa4a8e24e168aae8b657e9e89d033554cd5eb76ce4722ef5", topics: "nature sound science", text: "A case for silence, made by listening to nature. Directed by Matthew Mikkelsen and Palmer Morse." },
    ],
  },
  {
    key: 'people',
    title: 'People and stories',
    note: 'one life at a time',
    films: [
      { id: "TheInternetsOwnBoyTheStoryOfAaronSwartz", src: "archive", title: "The Internet's Own Boy: The Story of Aaron Swartz", channel: "Brian Knappenberger", duration: 7200, published: "2014-06-27", topics: "technology history internet", badge: "Full-length film", text: "The life of the programmer and activist who helped build the open web, and the case that ended it. Released under a Creative Commons licence." },
      { id: "265430964", title: "The Watchmaker", channel: "Aeon Video", duration: 541, published: "2018-04-18", thumb: "695451428-ec3160271a7c49339d2d03142819c89ec437fff6405c50860505f8bd982203b1", topics: "craft art technology", text: "Chaos and precision in all things: a philosophy of watchmaking. Directed by Marie-Cécile Embleton." },
      { id: "349683773", title: "Where Are All the Bob Ross Paintings? We Found Them.", channel: "The New York Times", duration: 650, published: "2019-07-23", thumb: "800715564-add45c1323cd2e9f253228d8ad1169763b6b58d6ff3ca95f4308c1ef69d08f23", topics: "art history television", text: "He painted more than 1,000 landscapes on television. So why can nobody buy one?" },
      { id: "59749737", title: "SLOMO", channel: "Josh Izenberg", duration: 974, published: "2013-02-15", thumb: "473524013-11ff1872da8f0340da18d66ca2df88c8ad49be70954ce22395f958a1727b38fc", topics: "sport science health", text: "A neurologist gives up his career to skate up and down the boardwalk, very slowly, every day." },
      { id: "355126055", title: "The King of Fish and Chips", channel: "The New York Times Op-Docs", duration: 539, published: "2019-08-21", thumb: "807829868-66bcfedb0ea7f74cda8df01d20389f6264fecd65ad99579caeb02546045afe59", topics: "cooking food history", text: "Haddon Salt built a fast food empire. Then Kentucky Fried Chicken came knocking. Directed by Ben Proudfoot." },
      { id: "193725563", title: "Unravel", channel: "Aeon Video", duration: 810, published: "2016-11-30", thumb: "605506802-795bc6e9a9338c1b2135ec1353a747957510c0562504adc44cf1416adb8bf8f5", topics: "environment society india", text: "Where your cast-off clothes end up, and what the women who take them apart think of us. Directed by Meghna Gupta." },
      { id: "892743434", title: "Nina & Irena", channel: "The New Yorker", duration: 1347, published: "2023-12-08", thumb: "1768383365-69d9e8e0fdd93edf544021df8b5dee179b9a47a297f0008e094e01ab318fbc76", topics: "history family", text: "A grandmother speaks about the sister who disappeared in the Second World War. Directed by Daniel Lombroso." },
      { id: "777015125", title: "Long Line of Ladies", channel: "The New York Times Op-Docs", duration: 1343, published: "2022-12-01", thumb: "1559241256-a59fc13d07a4df19c676765eb2cbbfbc2eeea251d5f00b629e29a8aad3918a06", topics: "society family tradition", text: "A girl and her Karuk community prepare for her coming-of-age ceremony. Directed by Rayka Zehtabchi and Shaandiin Tome." },
      { id: "1083561110", title: "The Fire This Time", channel: "Field of Vision", duration: 1568, published: "2025-05-12", thumb: "2014961664-c50ec3fc326d05d088c27480ba7233b203c045f315b2a2167f7084b788dc2ee4", topics: "history health politics", text: "Centuries of pandemics, riots and colonial violence, put side by side to explain the present." },
    ],
  },
];

const toResult = ({ id, src = 'vimeo', title, channel, duration, published, thumb, topics, badge = null, text }) => ({
  id,
  src,
  host: src === 'vimeo' ? 'vimeo.com' : 'archive.org',
  title,
  channel,
  thumbnail: src === 'vimeo' ? `https://i.vimeocdn.com/video/${thumb}-d_640` : `https://archive.org/services/img/${id}`,
  duration,
  views: null,
  published: `${published}T00:00:00.000Z`,
  url: src === 'vimeo' ? `https://vimeo.com/${id}` : `https://archive.org/details/${id}`,
  snippet: text,
  about: text,
  badge,
  topics,
});

export const pickRows = PICK_ROWS.map(({ key, title, note, films }) => ({ key, title, note, results: films.map(toResult) }));
export const PICKS = pickRows.flatMap((r) => r.results);
export const findPick = (src, id) => PICKS.find((p) => p.src === src && p.id === id) ?? null;

// One film for the top of the home page, another one each day (UTC), the same for everybody.
const FEATURED = pickRows.filter((r) => r.key === 'new' || r.key === 'nature').flatMap((r) => r.results);
export const pickOfTheDay = (now) => {
  const film = FEATURED[Math.floor(now / 86400000) % FEATURED.length];
  return { ...film, thumbnail: film.thumbnail.replace(/_640$/, '_1280') };
};

const fold = (s) => String(s).normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
const words = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// matcher(q)(text): every word of the search must start a word of the text. For a pick the text is its title, channel, topics
// and description. "documentary" and
// "film" say nothing here (they all are), so they are ignored next to other words, and alone they match everything.
const GENERIC = new Set(['documentary', 'documentaries', 'film', 'films']);
export function matcher(q) {
  const all = words(q);
  const wanted = all.filter((w) => !GENERIC.has(w));
  return (text) => {
    if (!all.length) return false;
    const have = words(text);
    return wanted.every((w) => have.some((h) => (w.length < 3 ? h === w : h.startsWith(w))));
  };
}
export function searchPicks(q) {
  const matches = matcher(q);
  return PICKS.filter((p) => matches(`${p.title} ${p.channel} ${p.topics} ${p.snippet}`));
}

// The films we picked by hand, documentaries first: every one was looked up at its source, is complete (not a trailer) and is embedded with the
// owner's own player. Why these sources and rules: docs/adr/0001 and 0002. How to add or retire one: docs/adr/0002.
// `thumb` is the image name that Vimeo's oEmbed answer gave; `topics` are extra search words; `published` is the upload date.
// No request is made for any of this: the home rows, the search and the watch page read this file.
export const PICK_ROWS = [
  {
    key: 'new',
    title: 'New documentaries',
    note: 'recent releases, newest first',
    films: [
      { id: "1253616377", title: "I Think About Birds", channel: "Johanna Gustin", duration: 763, published: "2026-12-08", thumb: "2235214844-032328c366c1601cd1351787eebe4e9965102733df2578189443c148f2efeddd", topics: "internet society", badge: "Vimeo Best of 2026", text: "A desktop documentary about an obsession with toxic online dating coaches, and the fear of loneliness underneath it." },
      { id: "1252536313", title: "The Boys and the Bees", channel: "Arielle Knight", duration: 1144, published: "2026-12-03", thumb: "2234091613-c909d35e200405535bd0c63c84664763d0d5342eb7e44dbde8394bb8ca400600", topics: "nature environment family animals", badge: "Vimeo Staff Pick", text: "On a farm in rural Georgia, two beekeepers teach their young sons about bees, love and looking after a home." },
      { id: "1252153244", title: "Some Kind of Refuge", channel: "Alexandra Kern", duration: 959, published: "2026-12-02", thumb: "2236734769-8dedc40cf0e991570efbf03d5ba863427039b644f2f47da18977f55577f7a3b2", topics: "society environment", badge: "Provincetown award", text: "A community of stilt houses on the edge of the Mississippi is fading, and its two oldest residents stay." },
      { id: "1251800528", title: "Listen", channel: "The New York Times Op-Docs", duration: 883, published: "2026-12-01", thumb: "2234095335-69b8e7a83ff118807dac704648ca0dd3768c347c65e09a49c67dcf730bc4f773", topics: "nature sound science", badge: "Vimeo Staff Pick", text: "A film for the ears: what happens when we stop looking at the world and start hearing it." },
      { id: "1251136549", title: "Buckskin", channel: "Mars Verrone", duration: 1055, published: "2026-11-29", thumb: "2232819252-db3aaa01785c6133516a3d1ef4eec41526d5565a42ed9ef4d0796fb2d8a967f5", topics: "nature science history family", badge: "Vimeo Staff Pick", text: "Carroll B. Williams Jr. was one of the first Black forest scientists in the United States. His daughter and grandchild talk with him about it." },
      { id: "1249436870", title: "Ramón Who Speaks to Ghosts", channel: "Shervin Kermani", duration: 454, published: "2026-11-23", thumb: "2230203672-55ae7cae93faf407f4014ba0bcd31160534b1beff96b7f8417d25218c3c61266", topics: "nature volcano travel sound", badge: "Vimeo Best of 2026", text: "After a volcanic eruption, Ramón walks the island of La Palma with his microphone, looking for ghosts." },
      { id: "1247032682", title: "Gold Man", channel: "Aeon Video", duration: 828, published: "2026-11-15", thumb: "2230233155-b8da8948dcbf3a8cfd73b2eceeb243549b83bb377f9c126bfdb191e193a80b70", topics: "society india", text: "Staying gold is a blessing and a burden for a local celebrity in India. Directed by Rishi Chandna." },
      { id: "1244254462", title: "Gatorville", channel: "Freddie Gluck", duration: 1124, published: "2026-11-06", thumb: "2223015373-e371b8678886a6fe51c3a7690ba02ff0887ad004d53e173321476f8879b83013", topics: "animals family nature", text: "A brother and sister grow up on their parents' alligator sanctuary in Colorado, and begin to grow apart. Chosen by Aeon." },
      { id: "1242476309", title: "Stalin Boys", channel: "The New York Times Op-Docs", duration: 1283, published: "2026-11-02", thumb: "2220842278-a14ceea2fde6503383a9b7090be52d6372f5fa13e012038a90658e87c40cbc6a", topics: "history education school", badge: "Vimeo Best of 2026", text: "Four middle school boys in a Texas border town write a play about Joseph Stalin for the state history fair, and meet their own ideas about power." },
      { id: "1242491145", title: "Penny, Here", channel: "Jackson Kroopf", duration: 1125, published: "2026-11-02", thumb: "2220755660-1f47c2cb566f2653f33bd994e34f1ae9cc6d0297804751dccdfa5299d760eb9f", topics: "society music art", text: "After half a century in Big Sur, a 95-year-old reader of the poet Hafiz improvises at the piano and lives in the present. Chosen by Aeon." },
      { id: "1231817291", title: "Beeps", channel: "The New Yorker", duration: 908, published: "2026-09-30", thumb: "2207069220-eb00dadecaf15e0240c7b4dd54f3f6d25afb9e21b43028c37633bad09676c186", topics: "city society", badge: "Vimeo Staff Pick", text: "A smoke alarm is dying somewhere nearby. Two young men set out to find it and make it stop. Directed by Kirk Johnson." },
      { id: "1226433979", title: "A New Inferno", channel: "Jonathan Pickett", duration: 942, published: "2026-09-13", thumb: "2200410641-dbbb9d0c261a563b340319469421ff555ad1b210a5831f04f809e77ad2b3df05", topics: "climate health science city", badge: "Vimeo Staff Pick", text: "In the hottest days of a Phoenix summer, paramedics try to save people from heatstroke by packing them in ice. Made for The New York Times Op-Docs." },
      { id: "1222710784", title: "The Spectacle", channel: "The New Yorker", duration: 1200, published: "2026-08-31", thumb: "2195737884-366682f015b0a1a6a48c2f6b7920d11606cd77e8ee3fa76ccabbf8b0493b2647", topics: "travel technology society", text: "Yasmin van Dorp films beautiful destinations, and the crowds with phones who come to photograph them." },
      { id: "1221193332", title: "How the West Was Fun", channel: "Aeon Video", duration: 870, published: "2026-08-25", thumb: "2204256324-43ca16dfd1217a0454d9907925a5a395e98540714be3347b10a7a032edfe589f", topics: "history travel society", text: "Why people still love to step into the American West, real or not. Directed by Sue Ding and Sarah Garrahan." },
      { id: "1219984647", title: "Passersby", channel: "Aeon Video", duration: 1579, published: "2026-08-20", thumb: "2215707135-76f71e059f0c434e961b132f45a6d4fa374e4e20549f59a33df387784e8b1aba", topics: "city society travel", text: "A wide portrait of Los Angeles through the people on its streets. Directed by Sue Ding and Sarah Garrahan." },
      { id: "1214268491", title: "Mud Below, Sun Above", channel: "Aeon Video", duration: 932, published: "2026-07-30", thumb: "2185155187-2241f186e7ebb3cdb869dcdcfa37ac0d87c5c0af6b9363d9e05bdcd5869cd470", topics: "environment society vietnam", text: "Meet Bể, one of the older women who keep Vietnam's vital and overlooked recycling network going. Directed by Kate Villevoye." },
      { id: "1210884809", title: "I Won't Remain Alone", channel: "Aeon Video", duration: 900, published: "2026-07-17", thumb: "2209495794-ffa50e66700cbea7c8b5a02cbb46d949513f6903e82a4b0f21b44188644e3018", topics: "health family iran", text: "An Iranian couple look for the person who received their late son's heart. Directed by Yaser Talebi." },
      { id: "1201619028", title: "The Diffusion Pilot", channel: "Aeon Video", duration: 433, published: "2026-06-15", thumb: "2177841866-c479383dcb8ce6a2bbf28479db95bc91ea6f70ccbf14783827dc13f4b1806c0a", topics: "art technology ai animation", text: "An animator asks what making art means in the age of tireless AI, and takes some control back. Directed by Aurelijus Čiupas." },
      { id: "1151361225", title: "Divers", channel: "Geordie Wood", duration: 420, published: "2026-01-04", thumb: "2102537879-8c1f8f806534793aef9a9ed080090917e7e6179e317e39a86cb96e878a66f80e", topics: "sport society", text: "Days at a camp for elite high divers: the nerves at the edge of the platform, and the calm of the jump. Chosen by Aeon." },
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
      { id: "243978297", title: "Anaiyyun: Prayer for the Whale", channel: "Kiliii Yüyan", duration: 506, published: "2017-11-21", thumb: "748455282-d7a6df196d00579c57c4a5cc5d67735943da5ab558b5b1de6b70de1680c8dbba", topics: "nature sea animals tradition arctic", text: "An Iñupiaq crew waits on the sea ice of the Arctic Ocean for a whale, and the waiting becomes a prayer. Shows a whale hunt. Chosen by Aeon." },
      { id: "1147325999", title: "Sandcastles", channel: "Field of Vision", duration: 1034, published: "2025-12-17", thumb: "2097067891-90d8987eec6a153f8af211fe050691df5453a7dae6bda47cd555d2f1c5a6d489", topics: "environment history city", text: "Two Singapores: one that imports sand to grow, and a ghost town in Michigan that lies buried under it." },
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
      { id: "1104564189", title: "The Passing", channel: "The New Yorker", duration: 1067, published: "2025-07-25", thumb: "2043313497-360460224b8346a8b2688e1340a6daf397372a82df817e7f47373d6d169a5a35", topics: "animals health family", badge: "Vimeo Staff Pick", text: "A vet in Austin drives from home to home to be with pets and their owners. Directed by Patrick Bresnan and Ivete Lucas." },
      { id: "1075981556", title: "The Black Panther Cubs: When the Revolution Doesn't Come", channel: "The Guardian", duration: 1554, published: "2025-04-16", thumb: "2005689216-8eb36d00d808e42e76e293df31faf62a854432a73da7cc2af60e6be9ab1dd2c2", topics: "history politics family", badge: "Vimeo Staff Pick", text: "The children of the Black Panther party grew up with a promise that was never kept. Now they look back." },
      { id: "1058060438", title: "Mzia Leaves the Room", channel: "Madeline Leary", duration: 657, published: "2025-02-18", thumb: "1984455806-f38d9fb43c4abe8c0545aa666d6200391d94c8715ff5e213ec85c8b619b4fc92", topics: "travel society city", text: "A 77-year-old lift operator in Tbilisi leaves her building for the first time in 19 years." },
      { id: "1053959997", title: "Christmas, Every Day", channel: "Faye Tsakas", duration: 815, published: "2025-02-05", thumb: "1979236485-353e960eb621276ca4402d2ba7bb04828750e27bf0f4c61b78876aef1ccf48ff", topics: "internet technology family", badge: "Vimeo Best of 2025", text: "Two girls in rural Alabama sell fashion and beauty to thousands of followers from their bedroom." },
      { id: "848863798", title: "Chicken Stories", channel: "The New Yorker", duration: 1059, published: "2023-07-26", thumb: "1702671687-828f6bdf7f560a1e0839c8367ec91b414ef4352441852ab93b2c1a392e757509", topics: "animals food society", badge: "Vimeo Staff Pick", text: "A group of friends start a farm together, with Siri as their guide. Directed by Jonathan Pickett." },
      { id: "470078466", title: "The Roots Weaver", channel: "Fernando Saldivia Yáñez", duration: 597, published: "2020-10-20", thumb: "983268137-ec928cbfe3a60f43bfe25cf40be99872477500cfd67c8a548919af9547476e3b", topics: "craft art tradition chile", badge: "Big Sky jury award", text: "Julia González weaves grass the way the Yaghan people of southern Chile always have, from the plant in the ground to the finished piece." },
    ],
  },
  {
    key: 'films',
    title: 'Short films',
    note: 'award-winning stories and animation, newest first',
    films: [
      { id: "1250129678", title: "Dream Creep", channel: "Carlos A.F. Lopez", duration: 760, published: "2026-11-25", thumb: "2232414063-c9a305724f47f335f1f3e6fd0fe4da40d01e35801e8b6e5ad2cf9ce562e6d6f7", topics: "horror fiction", badge: "Vimeo Best of 2026", text: "A couple wakes at night to sounds from a place where no sound should come from. Horror, not for children." },
      { id: "1246752032", title: "Jazz Infernal", channel: "Will Niava", duration: 1008, published: "2026-11-13", thumb: "2227779944-57e0a3fb0e4e336edceeee09253717aec6a8b346072c81e11e77f865ce640b8d", topics: "music jazz fiction", badge: "Sundance jury award", text: "A story told to the sound of jazz. It won the jury award for international fiction at Sundance in 2026." },
      { id: "1245566075", title: "We Were Here", channel: "The New Yorker", duration: 669, published: "2026-11-10", thumb: "2224726418-2a38e5327f00fcf1bcc7988b555b41c57c34602da08181b00224985e2c7527d2", topics: "comedy ai technology india fiction", badge: "Vimeo Best of 2026", text: "A.I. is taking their place, so a group of Indian uncles plans to sabotage it. A mockumentary by Pranav Bhasin." },
      { id: "1234190827", title: "Paper Trail", channel: "Don Hertzfeldt", duration: 852, published: "2026-10-08", thumb: "2210099538-c8d668916f0e1b7a9a1f5d7035e69d29c6c709c0a224f6dcfc8c3d0316455aa1", topics: "animation art fiction", badge: "Vimeo Best of 2026", text: "A whole life, told through the paper it leaves behind." },
      { id: "1231004615", title: "Paradise Man (ii)", channel: "Jordan Michael Blake", duration: 738, published: "2026-09-28", thumb: "2206596083-9e4eaaa7aaa5343aba9b15d75d078abfb2e6c68b6cb948cd691b8d7cf225ed14", topics: "animation comedy fiction", badge: "Vimeo Staff Pick", text: "Paradise Man looks for meaning in a universe that cannot be known. He would also like to talk about golf." },
      { id: "1225756547", title: "What If They Bomb Here Tonight?", channel: "Samir Syriani", duration: 1008, published: "2026-09-10", thumb: "2205164271-69f2b220c38ccf0cdc5857b3c2cecb8abe889bdbfe36b5f98448f6ee955a9dd4", topics: "family war lebanon fiction", badge: "Vimeo Staff Pick", text: "A couple in Lebanon love the glass wall that lets the sun into their home. Then the air strikes begin, and at night they lie awake under it." },
      { id: "1206142064", title: "WassupKaylee", channel: "Pepi Ginsberg", duration: 1193, published: "2026-07-01", thumb: "2174934807-19cee1bf764590ca0a47eb7d46ca872476318e9e7ed055ee91b74829af23bcf7", topics: "internet society fiction", badge: "Vimeo Staff Pick", text: "A 17-year-old who makes prank videos moves into a house full of influencers, and learns how far she will go to belong." },
      { id: "1204143719", title: "Grandma Nai Who Played Favorites", channel: "Chheangkea", duration: 1129, published: "2026-06-24", thumb: "2172478494-4a3a44918dfdd9bdca041b0a5739d93b03e8e70f1b07c85307d901d6b27e9b06", topics: "family comedy cambodia fiction", badge: "Sundance jury award", text: "Dead Grandma Nai slips out of her peaceful afterlife when she hears that her queer grandson is about to get engaged to a woman." },
      { id: "1149031838", title: "Playing God", channel: "Onira", duration: 540, published: "2025-12-23", thumb: "2099475355-b2ff43c646ef5a502b2726386c9bdf2d6e6d88dd7ff9ab3b7914fd67583f88ee", topics: "animation craft fiction", badge: "Oscar shortlist", text: "Nine minutes of stop motion that took seven years to make. Directed by Matteo Burani." },
      { id: "1146762518", title: "Far Away", channel: "T43 Films", duration: 620, published: "2025-12-15", thumb: "2096356720-df91d5a33c0bc69382117c9f64dafef0371f4f6004699adc024a5cdc27c7c6b0", topics: "society health fiction", badge: "Short Awards winner", text: "A woman is overwhelmed by grief, and her friend will not leave her side. They get through it with dark jokes. Directed by Emily Murnane." },
      { id: "1144890021", title: "Bunnyhood", channel: "Mansi Maheshwari", duration: 552, published: "2025-12-09", thumb: "2093645427-0ecdd3eeee9846d03cf7ead0cc1e7d14c34447bf32ae8bf894a22dc95090aabc", topics: "animation family fiction", badge: "Vimeo Staff Pick", text: "Mum would never lie, would she? A sudden trip to the hospital gives Bobby the answer." },
      { id: "1138248349", title: "A Bear Remembers", channel: "Zhang + Knight", duration: 1203, published: "2025-11-18", thumb: "2084551378-2d500d442b25ca58722aab3e62d9ca47a8c9ac2e57afe061995a01c8fd71ac92", topics: "folklore sound fiction", badge: "Vimeo Best of 2025", text: "A boy hunts for the strange sound that haunts his village. An old woman remembers a bear spirit." },
      { id: "1134364807", title: "Rizoo", channel: "The New Yorker", duration: 952, published: "2025-11-06", thumb: "2079313834-6d6fa51b7a7974c3e5a994bf2bfb1421b5c7e905e3656c8a9d18d290e3ea8653", topics: "iran school family fiction", text: "A rebellious girl wants to know when, and why, she has to wear a hijab. Directed by Azadeh Navai." },
      { id: "1133479903", title: "The Truck", channel: "Liz Rao", duration: 817, published: "2025-11-04", thumb: "2097060978-d2fc6916b7d64b24eb752d72d3dae1c8968dcd53278f4e79b3c8487ed81c4e71", topics: "society health fiction", badge: "Vimeo Staff Pick", text: "Two teenagers in a small American town try to buy a morning-after pill, and everybody is watching." },
      { id: "1117117497", title: "Ma Mère et Moi", channel: "Emma Branderhorst", duration: 1136, published: "2025-09-09", thumb: "2056957649-c981ee76afcabbc534e0e5e559db9e9d48adb444ff2e235d2a23cd186b325e93", topics: "family travel fiction", badge: "Vimeo Staff Pick", text: "A mother and her 17-year-old go on what may be their last trip together, and neither says so." },
      { id: "1099020986", title: "Tea", channel: "Blake Winston Rice", duration: 749, published: "2025-07-05", thumb: "2034303024-8858a2a623e0e918dbf3369e9b0a60ef71fa38741ede80fcc83f4a450550baa9", topics: "comedy fiction", badge: "Vimeo Staff Pick", text: "He is practising how to ask her out when a hornet stings him in the throat, and he is very allergic." },
      { id: "1093837607", title: "Margarethe 89", channel: "Eddy", duration: 1152, published: "2025-06-16", thumb: "2027550395-04b0d5d101c0d3c48dc9ba8455dc86ff5d90eb19515568932f234b80cbbfb0bd", topics: "animation history germany music fiction", badge: "Vimeo Staff Pick", text: "Leipzig, 1989: a young punk is locked away in a psychiatric hospital as the East German state falls apart. Directed by Lucas Malbrun." },
      { id: "1082377130", title: "Dissolution", channel: "Anthony Saxe", duration: 938, published: "2025-05-07", thumb: "2013355647-2d6f938d70139fd518ded8b01b005eb6fbaf61ebcedf2b574ed44dfa06316f4d", topics: "family health fiction", badge: "Vimeo Best of 2025", text: "A couple meets to sign the divorce papers, and she sees how frail he has become." },
      { id: "939135094", title: "The Flying Sailor", channel: "The New Yorker", duration: 475, published: "2024-04-25", thumb: "1840840501-afff67e88eb7b1d3a84c442a9e782bd7ec788e30891f2a13be409524b5b0fd2b", topics: "animation history sea fiction", badge: "Oscar nominee", text: "Two ships collide in a harbour and a sailor is blown into the sky, where his life passes by. Directed by Amanda Forbis and Wendy Tilby." },
    ],
  },
  {
    key: 'music',
    title: 'Music',
    note: 'musicians, instruments and music films',
    films: [
      { id: "1186905520", title: "GENER8ION: Storm", channel: "Romain Gavras", duration: 455, published: "2026-04-27", thumb: "2150704111-d8fd93676ce8ab1ea6d0da7b63639cd611b80739de0c10609aed31b52f824326", topics: "music dance", badge: "Vimeo Best of 2026", text: "A music film with Yung Lean and the choreography of Damien Jalet." },
      { id: "1171427050", title: "Deep in My Heart is a Song", channel: "Jonathan Pickett", duration: 962, published: "2026-03-07", thumb: "2131153627-54e7020ad2d95e360ccb30c33b08d44c7adb2a748179bb9640c2a0e37d8b21ec", topics: "music fiction", badge: "Vimeo Staff Pick", text: "An ageing country singer who can hardly pay his bills is offered a strange private concert. The cowboy singer Johnny Bencomo plays himself." },
      { id: "242773404", title: "The Workshop", channel: "Aeon Video", duration: 390, published: "2017-11-14", thumb: "666731564-8d0d91a3dc959731cc1800cf83aa8903b1bf320f59d980c8eb34331ea9c4572c", topics: "music craft instruments", text: "A violin is made by hand, from carving the wood to the last coat of varnish. Directed by Brendan Leahy." },
      { id: "340087842", title: "Broken Orchestra", channel: "Topic", duration: 707, published: "2019-06-03", thumb: "788317851-0613007c27fd9914ac22c092c9857749c8ab554944e629450ff933706c749500", topics: "music education craft", badge: "Vimeo Staff Pick", text: "Thousands of school instruments in Philadelphia lay broken. Then the city found a way to play them." },
      { id: "64618444", title: "Battle of the Jazz Guitarist", channel: "Mark Columbus", duration: 438, published: "2013-04-23", thumb: "2097818508-95aea840cc0f3a522704d9bd77870d6cc0a5754f25cb47bfd297099b19f08d84", topics: "music jazz family history", badge: "Student Oscar finalist", text: "He was a famous jazz guitarist in Fiji, and gave it up to give his family a life in America." },
    ],
  },
];

// The kinds of videos (GROUPS in src/feeds.js) that a film is shown under: the one of its row, and those its topics name.
const groupsOf = (row, topics) => {
  const has = new Set(topics.split(' '));
  return [row === 'films' || row === 'music' ? row : 'documentaries', has.has('science') && 'science', has.has('technology') && (has.has('ai') || has.has('internet')) && 'technology', has.has('music') && 'music', has.has('craft') && 'making'].filter((g, i, all) => g && all.indexOf(g) === i);
};

const toResult = (row, { id, src = 'vimeo', title, channel, duration, published, thumb, topics, badge = null, text }) => ({
  groups: groupsOf(row, topics),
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

export const pickRows = PICK_ROWS.map(({ key, title, note, films }) => ({ key, title, note, results: films.map((f) => toResult(key, f)) }));
export const PICKS = pickRows.flatMap((r) => r.results);
export const findPick = (src, id) => PICKS.find((p) => p.src === src && p.id === id) ?? null;

// One film for the top of the home page, another one each day (UTC), the same for everybody.
const FEATURED = pickRows.filter((r) => r.key === 'new' || r.key === 'nature').flatMap((r) => r.results);
export const pickOfTheDay = (now) => {
  const film = FEATURED[Math.floor(now / 86400000) % FEATURED.length];
  return { ...film, thumbnail: film.thumbnail.replace(/_640$/, '_1280') };
};

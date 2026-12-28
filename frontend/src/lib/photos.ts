/**
 * Demo photography from Unsplash (free to use under the Unsplash License, https://unsplash.com/license).
 * Used for the demo members, their moments and the landing page. Real members' uploads replace these.
 * If an image fails to load, the brand illustration is shown instead.
 */
const u = (id: string, w = 900, h?: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}${h ? `&h=${h}&crop=faces` : ""}&q=75`;

/** Seeds 100+ are photos (member portraits and lifestyle shots). Lower seeds stay illustrations. */
export const memberPhotos: Record<number, string> = {
  // Portraits
  101: u("1568602471122-7832951cc4c5", 800, 1000), // Jordan
  102: u("1662850886700-4ec19bd30d11", 800, 1000), // Maya
  103: u("1489278353717-f64c6ee8a4d2", 800, 1000), // Priya
  104: u("1522529599102-193c0d76b5b6", 800, 1000), // Tunde
  105: u("1580489944761-15a19d654956", 800, 1000), // Aisha
  106: u("1600603406200-5b2a104684ac", 800, 1000), // Tom
  107: u("1757649734013-705dd6456c02", 800, 1000), // Amara
  108: u("1776781205743-33b4c1106adc", 800, 1000), // Chidi
  109: u("1756588534346-e8899364757b", 800, 1000), // Zainab
  110: u("1784651989032-b55410f21e52", 800, 1000), // Kwame
  111: u("1632765854612-9b02b6ec2b15", 800, 1000), // Ifeoma
  112: u("1614023342667-6f060e9d1e04", 800, 1000), // Emeka
  113: u("1770419252442-1485fd76cdb2", 800, 1000), // Adaeze (landing)
  // Lifestyle (second/third profile photos)
  201: u("1532980400857-e8d9d275d858", 800, 1000),
  202: u("1593443320739-77f74939d0da", 800, 1000),
  203: u("1459749411175-04bf5292ceea", 800, 1000),
  204: u("1563908865396-d51d56bfc94c", 800, 1000),
  205: u("1424581342241-2b1aba4d3462", 800, 1000),
  206: u("1529655683826-aba9b3e77383", 800, 1000),
  207: u("1546793665-c74683f339c1", 800, 1000),
  208: u("1497636577773-f1231844b336", 800, 1000),
  209: u("1540039155733-5bb30b53aa14", 800, 1000),
  210: u("1589489873423-d1745278a8f4", 800, 1000),
  211: u("1488462237308-ecaa28b729d7", 800, 1000),
  212: u("1524995997946-a1c2e315a42f", 800, 1000),
};

/** Photos for Moments, keyed by scene. */
export const scenePhotos: Record<string, string> = {
  brunch: u("1504754524776-8f4f37790ca0"),
  coffee: u("1512568400610-62da28bc8a13"),
  sunset: u("1644514257108-c6bda12379d6"),
  gig: u("1470229722913-7c0e2dbbafd3"),
  beach: u("1491378630646-3440efa57c3b"),
  city: u("1514729797186-944d57303199"),
  pizza: u("1762922425256-621f056e1ebb"),
  hike: u("1667122169237-f9826de1786b"),
  cocktail: u("1762922425290-2ae8c063baa1"),
  books: u("1495446815901-a7297e633e8d"),
  // Extra scenes (only used as photos)
  walk: u("1609674750700-33895b9b7ce1"),
  karaoke: u("1501386761578-eac5c94b800a"),
};

/** Landing page imagery. */
export const landingPhotos = {
  friends: u("1630952588640-0204d5d48021", 1200),
  // Sliding gallery on the landing page: a mix of people
  diverseSelfie: u("1758272133803-1cbb513689ca", 1200),
  diverseWave: u("1758275557296-0340762a4ab3", 1200),
  girlsNight: u("1607748862156-7c548e7e98f4", 1200),
  couple: u("1776217659293-99b03244039d", 1200),
  brunchClub: u("1771395834098-ded1cc2b297c", 1200),
  laughing: u("1511988617509-a57c8a288659", 1200),
  adaeze: u("1770419252442-1485fd76cdb2", 1000),
  toast: u("1568644396922-5c3bfae12521", 900),
  table: u("1681641090195-5adb0c54eeb0", 900),
  gig: u("1540039155733-5bb30b53aa14", 900),
  brunch: u("1504754524776-8f4f37790ca0", 900),
  coffee: u("1512568400610-62da28bc8a13", 900),
  coast: u("1644514257108-c6bda12379d6", 900),
};

/** Real uploads get a seed too, so every component can keep using <MemberArt seed={…} />. */
const uploaded = new Map<number, string>();
const byUrl = new Map<string, number>();
let nextSeed = 100_000;
export function seedForUrl(url: string) {
  let seed = byUrl.get(url);
  if (seed === undefined) {
    seed = nextSeed++;
    byUrl.set(url, seed);
    uploaded.set(seed, url);
  }
  return seed;
}
export const photoForSeed = (seed: number) => memberPhotos[seed] ?? uploaded.get(seed);

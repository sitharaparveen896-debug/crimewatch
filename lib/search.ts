/**
 * Ranked, typo-tolerant search over a list of records (in memory, no extra
 * service). Every word is matched as a whole word, the start of a word, part of a
 * word, a related word, or a word with one or two wrong letters, in that order.
 */
export interface SearchField {
  text: string;
  weight: number;
}
export interface SearchHit<T> {
  item: T;
  score: number;
}
export interface SearchResult<T> {
  hits: SearchHit<T>[];
  /** No record had every word, so records with some of the words are listed. */
  partial: boolean;
  /** The query with misspelt words replaced, when that is what was matched. */
  corrected: string | null;
}

/** Words that say nothing about a post. */
const SKIP = new Set("a an and are at by for from has have i in is it my near of on or the there to was were with".split(" "));

const SYNONYMS = [
  "theft stolen steal stealing stole thief thieves robbery robbed robbing robber snatch snatching snatched pickpocket burglary loot",
  "phone mobile cellphone smartphone",
  "motorcycle bike motorbike scooter two-wheeler wheeler",
  "car vehicle parked parking",
  "scam scammer scammed fraud cheat cheated cheating fake phishing",
  "cybercrime online otp upi qr hacking hacked",
  "harassment harass harassed harassing eve-teasing stalking followed molest catcalling unwanted",
  "drug drugs ganja mdma narcotic substance",
  "pothole road crossing signal speeding accident traffic",
  "light lights lighting dark lit unlit street-light",
  "job recruiter passport overseas abroad",
  "woman women girl girls lady ladies",
  "gold chain jewellery necklace",
  "purse wallet bag bags",
  "money payment pay cash bank",
  "river riverbank water boat",
].map((g) => new Set(g.split(" ").flatMap((w) => words(w))));
/** Safety words: a misspelt word is compared with these before the words of the posts. */
const KNOWN = [...new Set(SYNONYMS.flatMap((g) => [...g]))];
/** Everyday words are never what a misspelt search word was meant to be. */
const COMMON = new Set("their them they this that then than these those when where which while who will your you our not but after before about into over under also only very just more most some such other been being does did can could would should".split(" "));

function stem(w: string) {
  if (!/^[a-z]+$/.test(w) || w.length < 4) return w;
  return w.replace(/ies$/, "y").replace(/([^su])s$/, "$1");
}

export function words(text: string): string[] {
  return (text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(stem);
}

/** Search words without fillers and repeats. */
export function searchTerms(q: string): string[] {
  const all = words(q);
  const useful = all.filter((w) => !SKIP.has(w));
  return [...new Set(useful.length ? useful : all)].slice(0, 8);
}

/** Edit distance where swapping two neighbours counts once. Gives up above `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      row.push(d);
    }
    if (Math.min(...row) > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

const isLatin = (w: string) => /^[a-z0-9]+$/.test(w);

/** Whole word, start or part of a word. */
function direct(term: string, word: string): number {
  if (word === term) return 1;
  if (term.length >= 2 && word.startsWith(term)) return 0.8;
  // Malayalam and Tamil join endings to the word, so the shared start counts.
  if (!isLatin(term) && word.length >= 4 && term.startsWith(word)) return 0.7;
  if (term.length >= 4 && word.includes(term)) return 0.5;
  return 0;
}

function fuzzy(term: string, word: string): number {
  const max = term.length >= 7 ? 2 : term.length >= 4 ? 1 : 0;
  if (!max || /^\d/.test(term)) return 0;
  const d = distance(term, word, max);
  if (d <= max && (d === 1 || term[0] === word[0])) return d === 1 ? 0.6 : 0.42;
  // Still typing: compare with the same number of letters.
  if (term.length >= 5 && word.length > term.length && distance(term, word.slice(0, term.length), 1) === 1 && term[0] === word[0]) return 0.4;
  return 0;
}

/** Lists that stay the same between searches are split into words once. */
const split = new WeakMap<SearchField, string[]>();
function wordsOf(f: SearchField): string[] {
  let w = split.get(f);
  if (!w) split.set(f, (w = words(f.text)));
  return w;
}

export function search<T>(q: string, items: { item: T; fields: SearchField[] }[]): SearchResult<T> {
  const terms = searchTerms(q);
  if (!terms.length || !items.length) return { hits: [], partial: false, corrected: null };
  const docs = items.map(({ item, fields }) => ({ item, fields: fields.map((f) => ({ weight: f.weight, words: wordsOf(f) })) }));
  const vocabulary = new Set(docs.flatMap((d) => d.fields.flatMap((f) => f.words)));

  const fixes = new Map<string, string>();
  const matchers = terms.map((term) => {
    const found = new Map<string, number>();
    for (const w of vocabulary) {
      const s = direct(term, w);
      if (s) found.set(w, s);
    }
    const known = [...found.values()].some((s) => s >= 0.7) || SYNONYMS.some((g) => g.has(term));
    // Wrong letters are only considered when the word as typed leads nowhere.
    if (!known) {
      let best = 0;
      for (const w of [...KNOWN, ...vocabulary]) {
        if (SKIP.has(w) || COMMON.has(w)) continue;
        const s = fuzzy(term, w);
        if (s > (found.get(w) ?? 0)) found.set(w, s);
        if (s > best) {
          best = s;
          fixes.set(term, w);
        }
      }
    }
    const meant = fixes.get(term) ?? term;
    for (const group of SYNONYMS) {
      if (!group.has(term) && !group.has(meant)) continue;
      for (const w of vocabulary) if (group.has(w) && !found.has(w)) found.set(w, 0.35);
    }
    return found;
  });

  const scored = docs.map((d) => {
    let score = 0;
    let matched = 0;
    for (const m of matchers) {
      let best = 0;
      let total = 0;
      for (const f of d.fields) {
        let hit = 0;
        for (const w of f.words) hit = Math.max(hit, m.get(w) ?? 0);
        best = Math.max(best, hit * f.weight);
        total += hit * f.weight;
      }
      if (best > 0) matched++;
      score += best + total * 0.25;
    }
    return { item: d.item, score, matched };
  });

  const full = scored.filter((s) => s.matched === terms.length);
  const partial = full.length === 0;
  const hits = (partial ? scored.filter((s) => s.matched > 0) : full).sort((a, b) => b.matched - a.matched || b.score - a.score);
  const corrected = hits.length && fixes.size ? terms.map((t) => fixes.get(t) ?? t).join(" ") : null;
  return { hits: hits.map(({ item, score }) => ({ item, score })), partial: partial && hits.length > 0, corrected };
}
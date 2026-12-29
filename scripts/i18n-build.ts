/**
 * Builds lib/i18n/ml.json, ta.json and hi.json from lib/i18n/translations/*.txt.
 *   npx tsx scripts/i18n-build.ts
 *
 * Each text is a block of four lines (English, Malayalam, Tamil, Hindi) with an
 * empty line between blocks. "#" is a number and "{}" a changing part. A long
 * English line may be shortened to its unique beginning plus "~"; the full text
 * is then taken from the code (scripts/i18n-extract.ts). Lines starting with
 * "//" are notes.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DIR = path.join("lib", "i18n", "translations");
const known = execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/i18n-extract.ts", "all"], { encoding: "utf8", maxBuffer: 1e8 })
  .split(/\r?\n/)
  .filter((l) => l && !l.startsWith("## "));

const out: Record<string, string>[] = [{}, {}, {}];
const problems: string[] = [];
for (const file of readdirSync(DIR).sort()) {
  const text = readFileSync(path.join(DIR, file), "utf8").replace(/^\uFEFF/, "").replace(/\r/g, "");
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("//"));
    if (!lines.length) continue;
    if (lines.length !== 4) {
      problems.push(`${file}: ${lines.length} lines instead of 4 at "${lines[0].slice(0, 60)}"`);
      continue;
    }
    let en = lines[0];
    if (en.endsWith("~")) {
      const start = en.slice(0, -1);
      const hits = known.filter((k) => k.startsWith(start));
      if (hits.length !== 1) {
        problems.push(`${file}: ${hits.length} texts start with "${start}"`);
        continue;
      }
      // Numbers in the code become "#", as in the lookup.
      en = hits[0];
    }
    const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
    lines.slice(1).forEach((l, i) => {
      if (count(l, /\{\d?\}/g) !== count(en, /\{\}/g)) problems.push(`${file}: "{}" differs in language ${i + 1} of "${en.slice(0, 60)}"`);
      if (count(l, /#/g) !== count(en, /#/g)) problems.push(`${file}: "#" differs in language ${i + 1} of "${en.slice(0, 60)}"`);
      out[i][en] = l;
    });
  }
}
["ml", "ta", "hi"].forEach((code, i) => writeFileSync(path.join("lib", "i18n", `${code}.json`), JSON.stringify(out[i], null, 1) + "\n"));
console.log(`${Object.keys(out[0]).length} texts in each language.`);
if (problems.length) {
  console.log(problems.join("\n"));
  process.exitCode = 1;
}

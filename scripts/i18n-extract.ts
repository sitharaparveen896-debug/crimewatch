/**
 * Lists the English texts in the code that a visitor can see, one JSON string per line.
 *   npx tsx scripts/i18n-extract.ts [public|staff|all] [--missing]
 * --missing lists only the texts without a translation in lib/i18n/*.json.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const scope = process.argv.find((a) => ["public", "staff", "all"].includes(a)) ?? "all";
const STAFF = /[\\/](admin|police)[\\/]|validation-admin|queries[\\/](admin|police)/;
const SKIP = /[\\/]ai[\\/](claude|analyze|insights|publish-check)|global-error|storage\.ts|session\.ts|[\\/]db\.ts/;
const TEXT_ATTRS = /^(title|label|alt|placeholder|aria-label|description|text|heading|hint|note|body|subtitle|confirmLabel|linkText|empty|intro|message|name|cta|action|error|summary|triggerLabel|offlineNote|aria-roledescription)$/;
const NOT_TEXT = /^(className|class|href|src|id|key|type|role|d|viewBox|fill|stroke|htmlFor|rel|target|method|sizes|style|variant|tone|autoComplete|inputMode|pattern|accept|value|as)$/;

const files: string[] = [];
const walk = (dir: string) => {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f) && !SKIP.test(p)) files.push(p);
  }
};
["app", "components", "lib"].forEach(walk);

const found = new Map<string, string>();
const add = (raw: string, file: string) => {
  const s = raw.replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”").replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  if (/[A-Za-z]{2}/.test(s) && !found.has(s)) found.set(s, file);
};
/** A sentence or a capitalised label, not a class list, path, key or enum. */
const looksLikeText = (s: string) => /^[A-Z“"(]/.test(s.trim()) && /[a-z]/.test(s) && !/^[A-Z][a-z]+[A-Z]\w*$/.test(s) && !/[{}<>]|=>|^https?:/.test(s);

for (const file of files) {
  if (scope !== "all" && STAFF.test(file) !== (scope === "staff")) continue;
  const src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n: ts.Node, attr = "") => {
    if (ts.isImportDeclaration(n)) return;
    if (ts.isJsxAttribute(n)) {
      const name = n.name.getText();
      if (NOT_TEXT.test(name)) return;
      if (n.initializer && ts.isStringLiteral(n.initializer)) {
        if (TEXT_ATTRS.test(name)) add(n.initializer.text, file);
        return;
      }
      return void ts.forEachChild(n, (c) => visit(c, name));
    }
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      let run = "";
      const flush = () => {
        add(run, file);
        run = "";
      };
      for (const c of n.children) {
        if (ts.isJsxText(c)) run += c.text;
        else if (ts.isJsxExpression(c) && c.expression) {
          if (ts.isStringLiteral(c.expression)) run += c.expression.text;
          else {
            run += "{}";
            visit(c.expression);
          }
        } else if (!ts.isJsxExpression(c)) {
          flush();
          visit(c);
        }
      }
      flush();
      if (ts.isJsxElement(n)) visit(n.openingElement);
      return;
    }
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (looksLikeText(n.text) || TEXT_ATTRS.test(attr)) add(n.text, file);
      return;
    }
    if (ts.isTemplateExpression(n)) {
      const s = n.head.text + n.templateSpans.map((x) => "{}" + x.literal.text).join("");
      if (/[A-Za-z]{3}/.test(s) && !/[/_=]|className|px|rounded|-\d/.test(s)) add(s, file);
      n.templateSpans.forEach((x) => visit(x.expression));
      return;
    }
    ts.forEachChild(n, (c) => visit(c, attr));
  };
  visit(src);
}

// Text that is stored in the database: areas, safety tips and the demo reports.
if (scope !== "staff") {
  const seed = readFileSync("prisma/seed.ts", "utf8");
  const part = (a: string, b: string) => seed.slice(seed.indexOf(a), seed.indexOf(b));
  for (const [text, file] of [[part("const AREAS", "/* Demo users"), "areas"], [part("const TIPS", "function staffFromEnv"), "tips"], [readFileSync("scripts/demo-reports.ts", "utf8").split("const idOf")[0], "demo"]])
    for (const m of text.matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (/^[A-Z0-9][^/]*[a-z ]/.test(m[1]) && !/^[\d-]+[a-f0-9-]*$/.test(m[1])) add(m[1], `database: ${file}`);
}

const have = new Set<string>();
if (process.argv.includes("--missing"))
  for (const f of ["ml.json"]) {
    const p = path.join("lib", "i18n", f);
    if (existsSync(p)) Object.keys(JSON.parse(readFileSync(p, "utf8"))).forEach((k) => have.add(k));
  }
let last = "";
for (const [s, f] of found) {
  if (have.has(s.replace(/\d[\d,.:]*/g, "#")) || have.has(s)) continue;
  if (f !== last) console.log(`## ${(last = f)}`);
  console.log(s);
}

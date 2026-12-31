// Scans the build (or any files passed as arguments) for things that must never be published.
// If the private planning folder is present locally, its text is compared too. None of it is copied here.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('..', import.meta.url));
const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : [p]);
const args = process.argv.slice(2);
const files = (args.length ? args : [join(app, 'dist')]).flatMap(walk);
if (files.length === 0) throw new Error('Nothing to check. Run the build first.');

const TEXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.md', '.ts', '.tsx', '.yml', '.txt', '']);
const ALLOWED = args.length ? null : new Set(['.html', '.js', '.css', '.svg', '.woff2', '.woff']);
const patterns = [
  ['email address', /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.(edu|com|org|net|gov)\b/i],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['API key or token', /\b(sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|xox[abp]-[\w-]{10,})/],
  ['private library link', /chatgpt\.com\/(library|c)\b|libfile_[0-9a-f]{8}/],
];
const problems = [];

const privateDir = join(app, '..', 'GrantDesk-Handoff', 'local_only');
let phrases = [];
if (existsSync(privateDir)) {
  const seed = readdirSync(join(app, 'src/data/seed')).map((f) => readFileSync(join(app, 'src/data/seed', f), 'utf8')).join('\n');
  const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
  const json = walk(privateDir).filter((f) => f.endsWith('.json')).flatMap((f) => strings(JSON.parse(readFileSync(f, 'utf8'))));
  const notes = walk(privateDir).filter((f) => f.endsWith('.md')).flatMap((f) => readFileSync(f, 'utf8').split(/(?<=[.!?;:])\s+|\n/));
  // Bare public addresses such as a project's homepage are prefixes of ordinary links, so compare only specific ones.
  phrases = [...new Set([...json, ...notes].map((s) => s.trim()).filter((s) => s.length >= 40 && !seed.includes(s)))];
}

for (const f of files) {
  const name = relative(join(app, '..'), f);
  if (/local_only|\.map$|\.env/.test(name) || (ALLOWED && !ALLOWED.has(extname(f)))) problems.push(`${name}: unexpected file`);
  if (!TEXT.has(extname(f))) continue;
  const text = readFileSync(f, 'utf8');
  for (const [label, re] of patterns) if (re.test(text)) problems.push(`${name}: ${label}`);
  phrases.forEach((p) => { if (text.includes(p)) problems.push(`${name}: private text "${p.slice(0, 40)}..."`); });
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`PASS: ${files.length} files, ${patterns.length} patterns, ${phrases.length} private phrases compared${phrases.length ? '' : ' (planning folder not present)'}.`);

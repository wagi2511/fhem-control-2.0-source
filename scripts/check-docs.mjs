import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const version = '1.4.0-development';
const current = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const native = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8')).expo.version;
if (current !== native || current !== '1.4.0') failures.push(`Prepared app version mismatch: ${current} / ${native}`);
const enRoot = path.join(root, 'docs/en');
const deRoot = path.join(root, 'docs/de');
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? files(path.join(dir, item.name)).map((file) => path.join(item.name, file))
      : item.name.endsWith('.md') ? [item.name] : []);
}
const enFiles = files(enRoot).sort();
const deFiles = files(deRoot).sort();
if (enFiles.join('|') !== deFiles.join('|')) failures.push('DE/EN document pairs differ');
function inspect(file) {
  if (!existsSync(file)) { failures.push(`missing ${file}`); return null; }
  const text = readFileSync(file, 'utf8');
  const slug = (heading) => heading.trim().toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
  const anchors = (content) => new Set([...content.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => slug(match[1])));
  for (const match of text.matchAll(/(?<!!)\[[^\]]*\]\(([^)]+)\)/g)) {
    const [relative, fragment] = decodeURIComponent(match[1]).split('#');
    if (/^[a-z][a-z\d+.-]*:/i.test(relative)) continue;
    const target = path.resolve(path.dirname(file), relative || path.basename(file));
    if (!existsSync(target)) failures.push(`${path.relative(root, file)}: broken link ${relative}`);
    else if (fragment && /\.md$/i.test(target) && !anchors(readFileSync(target, 'utf8')).has(fragment.toLowerCase()))
      failures.push(`${path.relative(root, file)}: broken anchor ${match[1]}`);
  }
  return {
    text,
    headings: [...text.matchAll(/^(#{1,6})\s+.+$/gm)].map((match) => match[1].length).join(','),
    code: [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((match) => match[1]).join('\n'),
    technical: [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1])
      .filter((value) => /[./:+-]|\d|^(npm|npx|node|eas|preview|production|MIT|HTTPS|HTTP|CSRF|SVG|SecureStore|Expo Go)$/i.test(value)).sort().join('|'),
    version: text.includes(version),
  };
}
for (const name of ['README.md', 'README.de.md', 'CONTRIBUTING.md', 'SECURITY.md'])
  inspect(path.join(root, name));
for (const name of ['README.md', 'README.de.md']) {
  const readme = readFileSync(path.join(root, name), 'utf8');
  if (!readme.includes(version) && !readme.includes('v1.4.0')) failures.push(`${name}: development version missing`);
  if (!readme.includes(current)) failures.push(`${name}: prepared app version ${current} missing`);
}
for (const name of enFiles) {
  const en = inspect(path.join(enRoot, name));
  const de = inspect(path.join(deRoot, name));
  if (!en || !de) continue;
  if (en.headings !== de.headings) failures.push(`${name}: heading levels differ`);
  if (en.code !== de.code) failures.push(`${name}: fenced code examples differ`);
  if (en.technical !== de.technical) failures.push(`${name}: technical inline examples differ`);
  if (!en.version || !de.version) failures.push(`${name}: documentation version missing`);
  if (!en.text.includes(current) || !de.text.includes(current)) failures.push(`${name}: prepared app version missing`);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else console.log(`docs: ${enFiles.length} DE/EN pairs, headings, links, code and version checked`);

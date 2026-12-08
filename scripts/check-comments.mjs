import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((item) => {
    const file = path.join(directory, item.name);
    return item.isDirectory() ? files(file) : /\.(?:mjs|js|ts|tsx)$/.test(item.name) ? [file] : [];
  });
}
const failures = [];
let total = 0;
for (const directory of ['src', 'scripts', 'tests']) {
  for (const file of files(directory)) {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, readFileSync(file, 'utf8'));
    let token;
    while ((token = scanner.scan()) !== ts.SyntaxKind.EndOfFileToken) {
      if (![ts.SyntaxKind.SingleLineCommentTrivia, ts.SyntaxKind.MultiLineCommentTrivia].includes(token)) continue;
      total++;
      if (/[äöüßÄÖÜ]|\b(?:bitte|nicht|wird|werden|beim|diese|dieser|sicherung|geräte|raum|räume|fehler|übersetzung)\b/i.test(scanner.getTokenText()))
        failures.push(`${file}:${scanner.getTokenPos()}: possible German comment`);
    }
  }
}
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else console.log(`comments: ${total} own source comments scanned (heuristic language check)`);

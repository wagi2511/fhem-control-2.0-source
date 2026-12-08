import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

// Native iOS strings and the runtime catalog share one checked locale file per language.
// The runtime keeps using the existing typed TypeScript catalog; these are synchronized mirrors.
const root = process.cwd();
const source = ts.createSourceFile('messages.ts', readFileSync('src/i18n/messages.ts', 'utf8'), ts.ScriptTarget.Latest, true);
const expression = source.statements.find((node) => ts.isVariableStatement(node) &&
  node.declarationList.declarations[0]?.name.getText(source) === 'messages')?.declarationList.declarations[0]?.initializer?.expression;
if (!expression || !ts.isObjectLiteralExpression(expression)) throw Error('Missing messages catalog');
for (const locale of expression.properties) {
  const file = path.join(root, 'locales', `${locale.name.text}.json`);
  const document = JSON.parse(readFileSync(file, 'utf8'));
  document.translations = Object.fromEntries(locale.initializer.properties.map((entry) =>
    [entry.name.text, entry.initializer.text]));
  writeFileSync(file, `${JSON.stringify(document, null, 2)}\n`);
}

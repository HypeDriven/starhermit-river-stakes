// Adds English keys to assets/strings.json and assets/l10n/strings/*.json.
// usage: node tools/add-strings.mjs file.json   ({ "English key": { "de": "…", "fr": "…", … } })
// A locale takes its exact entry (e.g. "pt-BR"), else its language entry ("de"), else English.
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const path = new URL('assets/strings.json', root);
const tables = JSON.parse(readFileSync(path, 'utf8'));
const add = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const lang = (l) => (l.startsWith('yue') ? 'zh-HK' : l.split('-')[0]);
for (const [loc, table] of Object.entries(tables)) {
  for (const [key, tr] of Object.entries(add)) {
    table[key] = loc === 'en-US' ? key : tr[loc] ?? tr[lang(loc)] ?? (loc.startsWith('zh') ? tr.zh : undefined) ?? key;
  }
  writeFileSync(new URL(`assets/l10n/strings/${loc}.json`, root), JSON.stringify(table));
}
writeFileSync(path, JSON.stringify(tables));

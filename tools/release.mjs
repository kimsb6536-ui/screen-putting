// 사용법: node tools/release.mjs  → sw.js 버전을 갱신한다. 앱 파일을 고친 뒤 배포 전에 실행.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const app = new URL('../docs/', import.meta.url), sw = new URL('sw.js', app);
const src = readFileSync(sw, 'utf8').replace(/const VERSION = '.*?'/, "const VERSION = 'dev'");
const files = [...src.match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'(.*?)'/g)].map(m => (m[1] === './' ? 'index.html' : m[1]));
const h = createHash('sha256').update(src);
for (const f of files) h.update(readFileSync(new URL(f, app)));
const version = h.digest('hex').slice(0, 10);
if (process.argv.includes('--check')) {
  if (!readFileSync(sw, 'utf8').includes(`'${version}'`)) { console.error('sw.js 버전이 최신이 아닙니다. node tools/release.mjs 실행 필요'); process.exit(1); }
} else writeFileSync(sw, src.replace("'dev'", `'${version}'`));
console.log('version', version);

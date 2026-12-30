// npm run build:html 결과 + 게임 데이터 → HTML 파일 하나 (Dockerfile.html 이 실행)
// 사용: node --experimental-strip-types scripts/build-html.mjs <export_html_data.py 출력 폴더> <출력 파일>
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { calculate } from '../src/standalone/calculate.ts'
import { embedPlans, EMPTY_PLAN_BLOCK, readPlans } from '../src/standalone/planBlock.ts'

const ICON_SIZE = 64 // 화면에서 가장 큰 아이콘이 35px
const [dataDir, outFile] = process.argv.slice(2)
const readJson = (name) => JSON.parse(readFileSync(join(dataDir, name), 'utf8'))
const data = readJson('data.json')

// ── 계산기 검증: TS 결과가 Python(/api/calculate)과 같아야 함 ──
const byId = (list) => Object.fromEntries(list.map((v) => [v.id, v]))
const calcData = {
  items: byId(data.responses['/api/items'].items),
  recipes: byId(data.responses['/api/recipes'].recipes),
  buildings: byId(data.responses['/api/buildings'].buildings),
  extractors: Object.values(data.responses['/api/extractors'].extractors),
  constants: data.responses['/api/game-constants'],
  defaultRecipes: data.defaultRecipes,
}
function assertSame(actual, expected, path) {
  const key = path.split('.').pop()
  if (key === 'recipe') {
    assert.equal(actual?.id ?? null, expected, path)
  } else if (typeof expected === 'number') {
    assert.ok(Math.abs(actual - expected) < 1e-6, `${path}: TS ${actual} / Python ${expected}`)
  } else if (expected && typeof expected === 'object') {
    assert.deepEqual(Object.keys(actual ?? {}).sort(), Object.keys(expected).sort(), path)
    for (const k of Object.keys(expected)) assertSame(actual[k], expected[k], `${path}.${k}`)
  } else {
    assert.equal(actual, expected, path)
  }
}
const expected = readJson('expected.json')
for (const { body, result } of expected) assertSame(calculate(body, calcData), result, body.itemId)
console.log(`계산 검증: ${expected.length}건이 Python 결과와 일치`)

// ── 아이콘 축소 ──
const entries = Object.values(data.responses).flatMap((r) => Object.values(r)).flatMap((v) => Object.values(v ?? {}))
data.icons = {}
for (const path of new Set(entries.map((e) => e?.iconPath).filter(Boolean))) {
  const file = join(dataDir, 'icons', path)
  if (!existsSync(file)) continue
  const webp = await sharp(file)
    .resize(ICON_SIZE, ICON_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 90 })
    .toBuffer()
  data.icons[path] = `data:image/webp;base64,${webp.toString('base64')}`
}

// ── 한 파일로 합치기 ──
function asset(extension) {
  const files = readdirSync('dist/assets').filter((f) => f.endsWith(extension))
  assert.equal(files.length, 1, `dist/assets 의 ${extension} 파일은 하나여야 함: ${files}`)
  return readFileSync(join('dist/assets', files[0]), 'utf8')
}
// 코드 안 문자열의 </script>, <!-- 가 HTML 태그로 읽히지 않게 함 (JS 에서는 같은 문자열)
const js = asset('.js').replace(/<\/script/gi, '<\\/script').replaceAll('<!--', '<\\!--')
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Satisfactory Calculator</title>
${EMPTY_PLAN_BLOCK}
<style>${asset('.css')}</style>
</head>
<body>
<div id="root"></div>
<script id="game-data" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script type="module">${js}</script>
</body>
</html>
`

// ── 저장 검증: 특수문자가 든 플랜을 넣었다 빼도 나머지가 그대로여야 함 ──
const tricky = [{ id: '1', name: '</script><script>alert(1)</script> $& $1 "\\' }]
const saved = embedPlans(html, tricky)
assert.deepEqual(readPlans(saved), tricky)
assert.equal(embedPlans(saved, []), html)

writeFileSync(outFile, html)
const kb = (text) => `${Math.round(Buffer.byteLength(text) / 1024)}KB`
console.log(`아이콘 ${Object.keys(data.icons).length}개 ${kb(JSON.stringify(data.icons))}, 전체 ${kb(html)}`)

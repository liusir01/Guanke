'use strict'
// Run node tests/site-previews.cjs --refresh after replacing a screenshot.
// Add --changed to avoid re-encoding unchanged assets.
// Regeneration uses FFmpeg with libwebp. Verification only needs Node.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const root = path.resolve(__dirname, '../docs')
const index = path.join(root, 'index.html')
const source = fs.readFileSync(index, 'utf8')
// Check the entry points independently of binary metadata. The two build
// artifacts can be produced on different hosts before the release is staged.
const version=source.match(/class="version"[^>]*><i><\/i>i莞大 (\d+\.\d+\.\d+)/)?.[1]
assert.ok(version,'Missing app version')
assert.match(source,/<title>i莞大[^<]*东莞理工学院/)
assert.match(source,/非官方教务助手/)
assert.match(source,/<details open><summary>i莞大 /)
assert.ok(source.includes('releases/tag/v'+version+'"'))
const ids=[...source.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
assert.equal(new Set(ids).size,ids.length,'Duplicate section or control ID')
for(const [,id] of source.matchAll(/href="#([^"]+)"/g))assert.ok(ids.includes(id),'Missing anchor '+id)
for(const name of ['upgrade','xiaomi','compare'])assert.ok(source.includes('<details id="'+name+'">'))
for(const suffix of ['android.apk','ios-unsigned.ipa']){
 const file='Guanke-'+version+'-'+suffix
 assert.equal(source.split('href="./files/'+file+'" download="'+file+'"').length-1,2)
 for(const project of ['github.com/spark-official701/Guanke','gitee.com/Liu1Jiahua2/guanke-updates-test']){
  assert.ok(source.includes('href="https://'+project+'/releases/download/v'+version+'/'+file+'"'),project)
 }
}
assert.match(source,/class="theme"[^>]*aria-pressed=/)
assert.ok(source.includes('aria-label="上一张"')&&source.includes('aria-label="下一张"'))
const sizes = {android:480, iphone:480, style:448, free:448, grades:448, gpa:448, alerts:448, outline:448, analysis:448, school:448, profile:448, report:448, ipad:1024, widget:480, night:480}
const refresh = process.argv.includes('--refresh')
const changed = process.argv.includes('--changed')
const seen = new Set()
const updated = source.replace(/<img data-preview="(\w+)"(?: data-source="([a-f0-9]+)")? src="([^"]+)"([^>]*)>/g,
 (tag, key, oldHash, src, attrs) => {
  assert.ok(Object.hasOwn(sizes, key) && !seen.has(key), key)
  seen.add(key)
  const file = path.join(root, 'previews', key + '.png')
  const original=fs.readFileSync(file)
  assert.equal(original.toString('ascii',1,4),'PNG',file)
  const sourceWidth=original.readUInt32BE(16),sourceHeight=original.readUInt32BE(20)
  assert.equal(Number(attrs.match(/\bwidth="(\d+)"/)?.[1]),sourceWidth,key+' width')
  assert.equal(Number(attrs.match(/\bheight="(\d+)"/)?.[1]),sourceHeight,key+' height')
  const hash = createHash('sha256').update(original).digest('hex')
  const prefix = 'data:image/webp;base64,'
  if (refresh && (!changed || hash !== oldHash)) {
   const bytes = execFileSync('ffmpeg', ['-loglevel','error','-nostdin','-i',file,
    '-vf','scale='+sizes[key]+':-2:flags=lanczos','-frames:v','1','-c:v','libwebp',
    '-quality',key==='style'?'64':key==='school'?'52':key==='analysis'?'58':'65','-compression_level','6','-f','webp','pipe:1'])
   src = prefix + bytes.toString('base64')
  } else {
   assert.equal(hash, oldHash, 'Refresh the preview for '+key)
   assert.ok(src.startsWith(prefix), key)
  }
  const bytes = Buffer.from(src.slice(prefix.length), 'base64')
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  const format = bytes.toString('ascii',8,16)
  assert.ok(format === 'WEBPVP8 ' || format === 'WEBPVP8X')
  const width = format === 'WEBPVP8X' ? bytes.readUIntLE(24,3)+1 : bytes.readUInt16LE(26) & 0x3fff
  const height = format === 'WEBPVP8X' ? bytes.readUIntLE(27,3)+1 : bytes.readUInt16LE(28) & 0x3fff
  assert.equal(width,sizes[key])
  assert.ok(Math.abs(height-width*sourceHeight/sourceWidth)<=1,key+' aspect ratio')
  assert.ok(bytes.length > 1000 && bytes.length < 100000)
  assert.ok(source.includes('href="./previews/'+key+'.png"'))
  assert.match(attrs,/alt="[^"]+"/)
  return '<img data-preview="'+key+'" data-source="'+hash+'" src="'+src+'"'+attrs+'>'
 })
assert.deepEqual([...seen],Object.keys(sizes))
assert.match(updated,/img-src 'self' data:;/)
assert.ok(Buffer.byteLength(updated)<450000, 'Keep the initial page lightweight '+Buffer.byteLength(updated))
// The optional video is fetched only after the visitor opens the recording.
assert.match(updated,/media-src 'self';/)
assert.match(updated,/href="\.\/previews\/scroll\.mp4" data-film/)
assert.doesNotMatch(updated,/<video|<link[^>]+as="video"/)
const demo = fs.readFileSync(path.join(root, 'previews', 'scroll.mp4'))
assert.equal(demo.toString('ascii',4,8),'ftyp')
assert.ok(demo.length < 2600000 && demo.indexOf('moov') < demo.indexOf('mdat'))
assert.ok(demo.includes('avc1') && !demo.includes('soun'))
if (refresh) fs.writeFileSync(index,updated)
else assert.equal(updated===source,true)
console.log('Website previews verified:',seen.size, 'images in', Buffer.byteLength(updated), 'bytes')

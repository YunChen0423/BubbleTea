import {readFileSync} from 'node:fs'
import {generateKeyPairSync,sign,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const {publicKey,privateKey}=generateKeyPairSync('ed25519')
const code=readFileSync('worker/release.js','utf8').replace("import publicKey from './release-key.json'",'const publicKey='+JSON.stringify(publicKey.export({format:'jwk'})))
const {install,serveRelease}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const objects=new Map()
const bucket={async get(k){return objects.has(k)?new Response(objects.get(k)):null},async head(k){return objects.has(k)},async put(k,v){objects.set(k,v);return true}}
const html='<img src="/visual-3.jpg">'
global.fetch=async url=>new Response(url.endsWith('.jpg')?'photo':html)
function pack(run,body=html){
 const hash=s=>createHash('sha256').update(s).digest('hex')
 const data=JSON.stringify({run:String(run),sha:'a'.repeat(40),files:{'worker/board.html':hash(body),'public/visual-3.jpg':hash('photo')}})
 return {data,signature:sign(null,Buffer.from(data),privateKey).toString('base64')}
}
await assert.rejects(install(bucket,{...pack(1),data:'{}'}))
await install(bucket,pack(2))
await assert.rejects(install(bucket,pack(3,'tampered')))
await install(bucket,pack(1))
const get=path=>serveRelease(new Request('https://test.invalid'+path,{method:'HEAD'}),bucket,{},'fallback')
assert.equal((await (await get('/_release')).json()).run,'2')
assert.equal(await (await get('/')).text(),'<img src="/_published/visual-3.jpg">')
assert.equal(await (await get('/_published/visual-3.jpg')).text(),'photo')
console.log('Release checks passed')

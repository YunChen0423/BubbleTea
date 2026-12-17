import publicKey from './release-key.json'
const root = 'https://raw.githubusercontent.com/YunChen0423/BubbleTea/'
const active = 'releases/current.json'
const source = 'worker/board.html'
const keyFor = hash => 'releases/assets/'+hash
const bytes = new TextEncoder()
let nextCheck = 0
async function download(url) {
  const r = await fetch(url,{signal:AbortSignal.timeout(12000)})
  if (!r.ok) throw Error('GitHub returned '+r.status)
  return r
}
export async function install(bucket, envelope) {
  const {data,signature}=envelope
  const key=await crypto.subtle.importKey('jwk',publicKey,'Ed25519',false,['verify'])
  if (!await crypto.subtle.verify('Ed25519',key,Uint8Array.from(atob(signature),c=>c.charCodeAt(0)),bytes.encode(data)))throw Error('Invalid signature')
  const release=JSON.parse(data), {sha,run,files}=release
  if(!/^[a-f0-9]{40}$/.test(sha)||!/^\d+$/.test(run)||!files[source])throw Error('Invalid release')
  const prior=await bucket.get(active)
  if(prior && Number((await prior.json()).run)>=Number(run))return
  const entries=Object.entries(files)
  for(let i=0;i<entries.length;i+=4)await Promise.all(entries.slice(i,i+4).map(async ([name,hash])=>{
    const k=keyFor(hash)
    if(await bucket.head(k))return
    const r=await download(root+sha+'/'+name.split('/').map(encodeURIComponent).join('/'))
    const body=await r.arrayBuffer()
    const digest=await crypto.subtle.digest('SHA-256',body)
    const actual=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
    if(actual!==hash)throw Error('Asset checksum mismatch')
    await bucket.put(k,body)
  }))
  const saved=await bucket.put(active,data,{onlyIf:prior?{etagMatches:prior.etag}:{etagDoesNotMatch:'*'}})
  if(!saved)throw Error('Concurrent release, retry')
}
async function sync(bucket) {
  try {
    const manifest=await download(root+'normal-live/release.json?window='+Math.floor(Date.now()/60000))
    await install(bucket,await manifest.json())
  }catch(e){console.warn('Keeping previous storyboard release',e.message)}
}
export async function serveRelease(req,bucket,ctx,fallback) {
  const path=new URL(req.url).pathname
  if(path==='/_release'&&req.method==='POST'){
    if(!(Number(req.headers.get('content-length'))<=100000))return new Response(null,{status:413})
    try{await install(bucket,await req.json())}catch(e){return new Response('Release not installed',{status:422})}
  }
  if(!['GET','HEAD'].includes(req.method)&&path!=='/_release')return null
  const prior=await bucket.get(active)
  if((path==='/'||path==='/_release')&&req.method==='GET'&&Date.now()>nextCheck){
    nextCheck=Date.now()+60000
    ctx.waitUntil(sync(bucket))
  }
  const release=prior?await prior.json():null
  const headers={'Cache-Control':'no-store','X-Normal-Revision':release?.sha||'bundled'}
  if(path==='/_release')return Response.json({sha:release?.sha||'bundled',run:release?.run},{headers})
  if(path==='/'){
    // The bundled page supersedes the last pre-status GitHub release.
    const page=release&&release.sha!=='3ab2a1d5b219f506f644e1f3a81af227b089d188'&&await bucket.get(keyFor(release.files[source]))
    const html=page?(await page.text()).replaceAll('/visual-','/_published/visual-'):fallback
    return new Response(html,{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}})
  }
  if(!release)return null
  const file='public/'+decodeURIComponent(path.replace(/^\/_published\//,'/').slice(1))
  const hash=release.files[file]
  if(!hash)return null
  const obj=await bucket.get(keyFor(hash))
  if(!obj)return null
  const mime={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif',svg:'image/svg+xml',gif:'image/gif',ico:'image/x-icon',html:'text/html;charset=utf-8',json:'application/json',js:'text/javascript',mjs:'text/javascript',css:'text/css',pdf:'application/pdf',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',woff2:'font/woff2',txt:'text/plain;charset=utf-8'}
  return new Response(obj.body,{headers:{...headers,'Content-Type':mime[file.split('.').pop().toLowerCase()]||'application/octet-stream','X-Content-Type-Options':'nosniff'}})
}

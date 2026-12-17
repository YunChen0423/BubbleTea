// @ts-nocheck
import html from './board.html?raw'
import {env} from 'cloudflare:workers'
import {serveRelease} from './release.js'
export default {async fetch(req,bindings,ctx){
 const u=new URL(req.url),p=u.pathname,db=env.DB,bucket=env.BUCKET
 const bad=new Response('Invalid request',{status:400})
 if(p!=='/board'&&!p.startsWith('/media/')){
  const page=await serveRelease(req,bucket,ctx,html)
  if(page)return page
 }
 if(p.startsWith('/media/')){
  const id=p.slice(7)
  const row=await db.prepare("SELECT payload FROM board WHERE id=? AND kind='file'").bind(id).first()
  if(!row)return new Response(null,{status:404})
  const {name,type}=JSON.parse(row.payload)
  const obj=await bucket.get(id,{range:req.headers})
  if(!obj)return new Response(null,{status:404})
  const inline=/^(image\/(png|jpeg|webp|gif|avif)|video\/(mp4|webm|quicktime)|audio\/(mpeg|wav|ogg|mp4))$/.test(type)
  const h=new Headers({'Content-Type':inline?type:'application/octet-stream','Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(name),'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Accept-Ranges':'bytes'})
  if(obj.range && obj.range.offset!=null){const {offset,length}=obj.range;h.set('Content-Range','bytes '+offset+'-'+(offset+length-1)+'/'+obj.size);return new Response(obj.body,{status:206,headers:h})}
  return new Response(obj.body,{headers:h})
 }
 if(p!='/board')return new Response(null,{status:404})
 const owner=req.headers.get('x-device')
 if(!owner||!/^[-a-f0-9]{36}$/.test(owner))return bad
 if(req.method==='GET'){
 const rows=await db.prepare('SELECT id,shot,kind,payload,created,owner=? AS mine FROM board ORDER BY created,rowid').bind(owner).all()
 return Response.json(rows.results,{headers:{'Cache-Control':'no-store'}})
 }
 if(req.method!=='POST')return bad
 const shot=u.searchParams.get('shot'),kind=u.searchParams.get('kind')
 if(!/^[A-Za-z0-9.-]{1,12}$/.test(shot||''))return bad
 let id=crypto.randomUUID(),data
 if(kind==='file'){
 const name=u.searchParams.get('name'),n=Number(req.headers.get('content-length'))
 if(!name||name.length>300||!n||n>90*1024*1024)return bad
 data={name,type:req.headers.get('content-type')||''}
 await bucket.put(id,req.body)
 }else{
 if(Number(req.headers.get('content-length'))>50000)return bad
 const v=await req.json()
 if(kind==='remove'){
 const r=await db.prepare('DELETE FROM board WHERE id=? AND owner=? AND shot=? RETURNING kind').bind(v.id,owner,shot).first()
 if(!r)return bad
 if(r.kind==='file')await bucket.delete(v.id)
 return Response.json(true)
 }
 if(kind==='link'&&/^https?:\/\//i.test(v.url)&&typeof v.name==='string')data={name:v.name,url:new URL(v.url).href}
 else if(kind==='comment'&&typeof v.text==='string'&&v.text.trim())data={text:v.text.slice(0,3000),author:String(v.author||'').slice(0,40)}
 else if((kind==='note'&&typeof v.value==='string')||(kind==='status'&&['todo','doing','review','done'].includes(v.value))){id=shot+':'+kind;data={value:v.value}}
 else return bad
 }
 const now=Date.now()
 const write=db.prepare('INSERT OR REPLACE INTO board VALUES(?,?,?,?,?,?)').bind(id,shot,kind,JSON.stringify(data),owner,now)
 if(kind==='file'||kind==='link'){
   // Commit both changes together, respecting a concurrent review or approval.
   const start=db.prepare(`INSERT INTO board VALUES(?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,owner=excluded.owner,created=excluded.created
     WHERE json_extract(board.payload,'$.value')='todo'`)
     .bind(shot+':status',shot,'status',JSON.stringify({value:'doing'}),owner,now)
   await db.batch([write,start])
 }else await write.run()
 return Response.json({id})
}}

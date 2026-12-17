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
 if(kind==='pair'){
   const other=v.other
   const valid=(key)=>typeof key==='string'&&/^[E0-9.]{1,12}$/.test(key)&&html.includes('"id": "'+key+'"')
   if(!valid(shot)||!valid(other)||shot===other||!['todo','doing','review','done'].includes(v.status))return bad
   const now=Date.now()
   // A concurrent pairing must neither overlap nor overwrite any status.
   const join=db.prepare(`INSERT INTO board SELECT ?,?,'pair',?,?,?
     WHERE NOT EXISTS (SELECT 1 FROM board WHERE kind='pair'
     AND (shot IN (?,?) OR json_extract(payload,'$.other') IN (?,?)))`)
     .bind(id,shot,JSON.stringify({other}),owner,now,shot,other,shot,other)
   const sync=(key)=>db.prepare(`INSERT OR REPLACE INTO board
     SELECT ?,?,'status',?,?,? WHERE EXISTS(SELECT 1 FROM board WHERE id=?)`)
     .bind(key+':status',key,JSON.stringify({value:v.status}),owner,now,id)
   const [result]=await db.batch([join,sync(shot),sync(other)])
   return result.meta.changes?Response.json({id}):new Response('Already paired',{status:409})
 }
 if(kind==='split'){
   const result=await db.prepare("DELETE FROM board WHERE kind='pair' AND id=? AND shot=?").bind(v.id,shot).run()
   return result.meta.changes?Response.json(true):new Response('Pair changed',{status:409})
 }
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
 const upload=kind==='file'||kind==='link'
 if(upload||kind==='status'){
   const guard=upload?" WHERE json_extract(board.payload,'$.value')='todo'":''
   const update=` ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,owner=excluded.owner,created=excluded.created`+guard
   const value=JSON.stringify(upload?{value:'doing'}:data)
   const ops=[write]
   if(upload)ops.push(db.prepare('INSERT INTO board VALUES(?,?,?,?,?,?)'+update)
     .bind(shot+':status',shot,'status',value,owner,now))
   ops.push(db.prepare(`INSERT INTO board
     SELECT peer||':status',peer,'status',?,?,? FROM (
       SELECT CASE WHEN shot=? THEN json_extract(payload,'$.other') ELSE shot END AS peer
       FROM board WHERE kind='pair' AND (shot=? OR json_extract(payload,'$.other')=?)
     ) WHERE true`+update).bind(value,owner,now,shot,shot,shot))
   await db.batch(ops)
 }else await write.run()
 return Response.json({id})
}}

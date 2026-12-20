const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const html = fs.readFileSync('worker/board.html','utf8')
const els = {}
const get = id => els[id] ??= { classList:{toggle(){}},querySelectorAll:()=>[],setAttribute(k,v){this[k]=v} }
const document = {getElementById:get, documentElement:{}, querySelectorAll:()=>[],querySelector:()=>({getBoundingClientRect:()=>({bottom:80})})}
const script = html.split('<script>')[1].split('</script>')[0]
new vm.Script(script)
vm.runInNewContext(script.split('const prefs=')[0] + `
assert.equal(SHOTS.length,46)
assert.equal(new Set(SHOTS.map(s=>s.id)).size,46)
assert.equal(SHOTS.reduce((n,s)=>n+s.seconds,0),317)
for(const s of SHOTS){
 assert(directions[s.id] && TEAMS[s.team])
 for(const ref of s.refs)assert(REFS[ref])
}
for(const id of ['2.1','2.2','2.3','2.4','2.5','3.3.5','3.3.6','E.1','E.2'])assert.equal(SHOTS.find(s=>s.id===id).team,'I')
for(mode of ['chron','team']){
 render()
 for(const key of ['barEn','barZh']){
  $(key).onclick()
  assert.equal($(key)['aria-pressed'],'true')
  const guide=$('crew').innerHTML
  assert.equal(guide.split('data-plate=').length-1,6)
  assert(guide.includes(lang==='zh'?'荧光粉':'Fluoro pink'))
  assert(!guide.includes('undefined'))
  const c=$('content').innerHTML
  assert.equal(c.split('<article').length-1,46)
  assert.equal(c.split('class="direction"').length-1,46)
  assert.equal(c.split('data-assign=').length-1,46)
  assert(!c.includes('undefined'))
 }
}
pairs['1.6']=pairs['1.7']={first:'1.6',other:'1.7',id:'test'}
assets={'1.6':[{name:'A',url:'https://example.org/a'}],'1.7':[{name:'B',url:'https://example.org/b'}]}
for(mode of ['team','chron']){
 render()
 const html=$('content').innerHTML
 assert.equal(html.split('<article').length-1,45)
 assert.equal(html.split('data-status=').length-1,45)
 assert.equal(html.split('data-note=').length-1,46)
 const combined=shotCard(findShot('1.7'))
 assert(combined.includes('example.org/a')&&combined.includes('example.org/b'))
 assert.equal(combined.split('data-upload=').length-1,1)
 assert(combined.includes('data-post="1.7"'))
 query='1.7'
 assert.equal(cardGroups().flatMap(g=>g.items).filter(s=>s.id==='1.6').length,1)
 query=''
}
const four=['3.3.1','3.3.2','3.3.3','3.3.4']
for(const [first,other] of [four.slice(0,2),four.slice(2)])basePairs[first]=basePairs[other]={first,other,id:first}
pairs={...basePairs}
layers=readLayers([{shot:'shotGroups',kind:'note',payload:JSON.stringify({value:JSON.stringify([four])})}])
applyLayers(layers)
assert.deepEqual(members(findShot('3.3.4')).map(s=>s.id),four)
for(mode of ['team','chron']){
 render()
 const card=shotCard(findShot('3.3.3'))
 assert.equal(card.split('data-status=').length-1,1)
 assert.equal(card.split('data-upload=').length-1,1)
 for(const id of four)assert(card.includes('data-post="'+id+'"'))
 assert.equal(cardGroups().flatMap(g=>g.items).filter(s=>four.includes(s.id)).length,1)
}
applyLayers([four.concat('3.3.5')])
assert.equal(members(findShot('3.3.5')).length,5)
pairs={...basePairs};applyLayers(layers)
assert.equal(members(findShot('3.3.5')).length,1)
pairs={...basePairs};applyLayers([])
assert.equal(members(findShot('3.3.1')).length,2)
assert.equal(members(findShot('3.3.4')).length,2)
basePairs={};layers=[]
pairs={};assets={};mode='team'
for(const [phase,labels] of Object.entries(STATUS)){
 state['1.6']={status:phase}
 for(lang of ['zh','en']){
  render()
  const label=labels[lang==='zh'?0:1]
  assert($('sidebar').innerHTML.includes('class="shotPhase" data-phase="'+phase+'">'+label+'</span>'))
  assert($('content').innerHTML.includes('class="status shotPhase" data-phase="'+phase+'" data-status="1.6"'))
  assert(shotCard(findShot('1.6')).includes('value="'+phase+'" selected>'+label+'</option>'))
 }
}
state={}
lang='zh';render()
const originalCards=$('content').innerHTML
$('toggleDetails').onclick()
assert.equal($('toggleDetails').textContent,'展开分镜描述')
assert.equal($('toggleDetails')['aria-expanded'],'false')
assert.equal($('content').innerHTML,originalCards)
assert.equal(localStorage.normalVideoOnly,'true')
assets['1.6']=[{type:'video/mp4',url:'/media/test'}]
comments['1.6']=[{author:'Test',text:'Review this cut',created:1}]
const selectAll=document.querySelectorAll
const actions={},head={append(el){el.parentElement=this}},mat={append(el){el.parentElement=this}}
document.querySelectorAll=()=>[{querySelector:key=>({'.assetActions':actions,'.shothead':head,'.mathead':mat})[key]}]
placeAssetActions()
assert.equal(actions.parentElement,head)
videoOnly=false
placeAssetActions()
assert.equal(actions.parentElement,mat)
videoOnly=true
document.querySelectorAll=selectAll
const reviewCard=shotCard(findShot('1.6'))
for(const id of ['1.6','1.7']){
 const card=shotCard(findShot(id))
 assert(card.includes('class="controls assetActions"'))
 for(const attr of ['data-upload','data-file','data-link'])assert(card.includes(attr+'="'+id+'"'))
}
assert(reviewCard.includes('data-status="1.6"'))
assert(reviewCard.indexOf('<video controls')<reviewCard.indexOf('class="shotThreads"'))
assert(reviewCard.includes('Review this cut')&&reviewCard.includes('data-post="1.6"'))
assert(!html.includes('.shotTitle>:not(h3)'))
assert(!html.includes('.materials>:not(.attachments)'))
assets={};comments={}
lang='en';render()
assert.equal($('toggleDetails').textContent,'Show shot details')
assert(filePreview({type:'video/mp4',url:'/media/test'},'1.6').includes('<video controls'))
assert(filePreview({url:'https://example.org/a.mp4?t=1'},'1.7').includes('<video controls'))
$('toggleDetails').onclick()
assert.equal($('toggleDetails')['aria-expanded'],'true')
assert.equal(localStorage.normalVideoOnly,'false')
const testShot=SHOTS.find(s=>s.id==='2.1')
const craft=role(testShot)
shared['team2.1']='L'
applyTeams()
assert.equal(testShot.team,'L')
assert.equal(role(testShot),craft)
team='L'
assert(filters().includes(testShot))
team='I'
assert(!filters().includes(testShot))
team='all'
for(const shot of SHOTS)shared['team'+shot.id]='O'
applyTeams()
render()
assert(!$('overview').innerHTML.includes('NaN'))
assert.equal(groups().length,1)
shared={'team2.1':'bad'}
applyTeams()
assert.equal(testShot.team,'I')
`, {html,document,window:{addEventListener(){}},localStorage:{},crypto:require('node:crypto'),assert,URL}, {timeout:3000})
for(let n=3;n<=7;n++)assert(fs.existsSync('public/visual-'+n+'.jpg'))
console.log('Board checks passed')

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
  const c=$('content').innerHTML
  assert.equal(c.split('<article').length-1,46)
  assert.equal(c.split('class="direction"').length-1,46)
  assert.equal(c.split('data-assign=').length-1,46)
  assert(!c.includes('undefined'))
 }
}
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
`, {document,window:{addEventListener(){}},localStorage:{},crypto:require('node:crypto'),assert,URL}, {timeout:3000})
for(let n=3;n<=7;n++)assert(fs.existsSync('public/visual-'+n+'.jpg'))
console.log('Board checks passed')

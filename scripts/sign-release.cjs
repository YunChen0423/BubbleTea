const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { GITHUB_SHA: sha, GITHUB_RUN_ID: run, NORMAL_RELEASE_KEY, RUNNER_TEMP } = process.env
const key = crypto.createPrivateKey({key:Buffer.from(NORMAL_RELEASE_KEY,'base64'),format:'der',type:'pkcs8'})
const files = {}
function add(file) {
  if (fs.lstatSync(file).isSymbolicLink()) throw Error('No symlinks in releases')
  if (fs.statSync(file).isDirectory()) {
    for(const child of fs.readdirSync(file).sort())add(path.join(file,child))
    return
  }
  if (fs.statSync(file).size > 25*1024*1024) throw Error('Asset exceeds 25 MiB: '+file)
  files[file] = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}
add('worker/board.html')
add('public')
const data = JSON.stringify({sha,run,files})
const sig = crypto.sign(null, Buffer.from(data), key)
if (!crypto.verify(null, Buffer.from(data),crypto.createPublicKey({key:require('../worker/release-key.json'),format:'jwk'}),sig))throw Error('Signing key mismatch')
fs.writeFileSync(path.join(RUNNER_TEMP,'release.json'),JSON.stringify({data,signature:sig.toString('base64')}))

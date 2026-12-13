const fs=require('node:fs'),path=require('node:path')
const deps = process.env.CAREQUEUE_DEPS || path.resolve('node_modules')
const esbuild = require(path.join(deps,'esbuild'))
const read = p=>fs.readFileSync(p,'utf8')
const inline = (file,mime)=>'data:'+mime+';base64,'+fs.readFileSync('src/assets/'+file).toString('base64')
const icon=inline('favicon.svg','image/svg+xml')
const scene=inline('waiting-room.svg','image/svg+xml')
const font=inline('dm-sans.woff2','font/woff2')
let page=read('src/page.tsx')
  .replace('"/favicon.svg"',JSON.stringify(icon)).replace('"/waiting-room.svg"',JSON.stringify(scene))
const js=esbuild.buildSync({
 stdin:{contents:page,resolveDir:path.resolve('src'),loader:'tsx'},write:false,bundle:true,
 nodePaths:[deps],jsx:'automatic',minify:true,legalComments:'none',charset:'utf8',
 define:{'process.env.NODE_ENV':'"production"'},target:['es2020'],platform:'browser'
}).outputFiles[0].text
const css=read('src/style.css').replace('/dm-sans.woff2',font)
const notice=['react','react-dom','scheduler','lucide-react','jsqr'].map(m=>m+'\n'+read(path.join(deps,m,'LICENSE'))).concat(read('src/assets/DM-Sans-LICENSE.txt'),read('src/assets/QR-LICENSE.txt')).join('\n\n').replaceAll('--','—')
const html=['<!doctype html>','<html lang="en"><head><meta charset="utf-8">','<meta name="viewport" content="width=device-width,initial-scale=1">','<meta name="theme-color" content="#007e73">','<meta name="description" content="An interactive demonstration of outpatient tokens and waiting-time estimates with simulated data.">','<title>CareQueue | Smart Hospital Queue Management System</title>','<link rel="icon" href="'+icon+'">','<style>'+css+'</style></head>','<body><div id="app"></div><noscript>Enable JavaScript to run the CareQueue simulation.</noscript>','<script>'+js.replaceAll('</script','<\\/script')+'</script>','<!-- Third-party licenses\n'+notice+'\n-->','</body></html>'].join('\n')
fs.writeFileSync('index.html',html)
console.log('Built index.html',Buffer.byteLength(html),'bytes')

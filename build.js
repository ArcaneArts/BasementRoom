import {build} from 'esbuild'
import {mkdir,writeFile,readFile,copyFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

await mkdir('dist',{recursive:true})
const bundle=await build({entryPoints:['App.jsx'],bundle:true,write:false,minify:true,loader:{'.svg':'dataurl'},target:['safari16','chrome105'],define:{'process.env.NODE_ENV':'"production"'},legalComments:'inline'})
const fonts=await Promise.all([['DM Sans','@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal','100 900'],['Plex','@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal','500']].map(async ([family,file,weight])=>`@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${(await readFile(`node_modules/${file}.woff2`)).toString('base64')});font-weight:${weight};font-display:swap}`))
const content=`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Basement · Boardplan</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#fefefe"><link rel="manifest" href="./app.webmanifest"><link rel="icon" href="./mark.svg"><link rel="apple-touch-icon" href="./icon.png"><style>${fonts.join('')}${await readFile('style.css','utf8')}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script></body></html>`
await writeFile('dist/index.html',content)
await copyFile('mark.svg','dist/mark.svg')
await copyFile('icon.png','dist/icon.png')
await writeFile('dist/app.webmanifest',JSON.stringify({name:'Boardplan · Basement',short_name:'Boardplan',start_url:'./',display:'standalone',background_color:'#fefefe',theme_color:'#fefefe',icons:[{src:'icon.png',sizes:'512x512',type:'image/png'},{src:'mark.svg',sizes:'any',type:'image/svg+xml'}]}))
const worker=await readFile('worker.js','utf8')
await writeFile('dist/sw.js',worker.replace('BUILD_ID',createHash('sha256').update(content+worker).digest('hex').slice(0,12)))
console.log(`Built standalone planner: ${Math.round(content.length/1024)} KiB`)

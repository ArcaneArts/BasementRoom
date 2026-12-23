// Draws the app icon from the room's real footprint: node ios/icon.js
import {chromium} from 'playwright'

const width=131,depth=158,cutX=40,cutY=30,height=88,wall=9
const floor=[[0,0],[width,0],[width,depth-cutY],[width-cutX,depth],[0,depth]]
const rad=Math.PI/180,yaw=43*rad,pitch=34*rad
const raw=([x,y,z=0])=>[x*Math.cos(yaw)-y*Math.sin(yaw),(x*Math.sin(yaw)+y*Math.cos(yaw))*Math.sin(pitch)-z*Math.cos(pitch)]
const solid=[...floor.flatMap(([x,y])=>[[x,y,0],[x,y,-9]]),[-wall,-wall,height],[width,-wall,height],[-wall,depth,height]].map(raw)
const range=axis=>[Math.min(...solid.map(p=>p[axis])),Math.max(...solid.map(p=>p[axis]))]
const [left,right]=range(0),[top,bottom]=range(1),scale=Math.min(760/(right-left),740/(bottom-top))
const at=point=>{const [x,y]=raw(point);return `${(512+(x-(left+right)/2)*scale).toFixed(1)},${(512+(y-(top+bottom)/2)*scale).toFixed(1)}`}
const poly=(points,attributes)=>`<polygon points="${points.map(at).join(' ')}" ${attributes}/>`

const length=Math.hypot(cutX,cutY),along=[cutX/length,-cutY/length],across=[-cutY/length,-cutX/length]
const oak=['#8a5530','#744422','#9a6339','#683b1c','#7f4c29'],board=21,planks=[]
for(let row=0;row<11;row++)for(let col=-3;col<5;col++) {
  const start=col*92+(row*37)%92-60,point=(u,v)=>[width-cutX+along[0]*u+across[0]*v,depth+along[1]*u+across[1]*v]
  planks.push(poly([point(start,row*board),point(start+92,row*board),point(start+92,(row+1)*board),point(start,(row+1)*board)],`fill="${oak[(row*3+col*2+20)%5]}" stroke="#3d1f0c" stroke-width="4"`))
}
const back=(x,z)=>[x,0,z],side=(y,z)=>[0,y,z]
const panels=(place,span,fills)=>[[0,1/3],[1/3,2/3],[2/3,1]].map(([a,b],index)=>poly([place(a*span,0),place(b*span,0),place(b*span,height),place(a*span,height)],`fill="${fills[index%2]}" stroke="${fills[2]}" stroke-width="5" stroke-linejoin="round"`)).join('')
const skirt=[[width,0],[width,depth-cutY],[width-cutX,depth],[0,depth]]

const draw=(from,to)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs><linearGradient id="sky" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".42" r=".62"><stop stop-color="#ffd89a" stop-opacity=".5"/><stop offset="1" stop-color="#ffc46b" stop-opacity="0"/></radialGradient>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="26"/></filter><clipPath id="floor">${poly(floor,'')}</clipPath></defs>
<rect width="1024" height="1024" fill="url(#sky)"/>
<g transform="translate(0 44)" opacity=".42" filter="url(#soft)">${poly(floor.map(([x,y])=>[x,y,-9]),'fill="#020a24"')}</g>
${skirt.slice(1).map((end,index)=>poly([[...skirt[index],0],[...end,0],[...end,-9],[...skirt[index],-9]],`fill="${['#4a2711','#643719','#3d1f0c'][index]}"`)).join('')}
<g clip-path="url(#floor)">${planks.join('')}<rect width="1024" height="1024" fill="url(#glow)"/></g>
${panels(side,depth,['#dbe6ff','#cddbff','#a4bbf2'])}${panels(back,width,['#ffffff','#f1f5ff','#bfd0f9'])}
${poly([[0,0,0],[width,0,0],[width,0,7],[0,0,7]],'fill="#d5e1ff"')}${poly([[0,0,0],[0,depth,0],[0,depth,7],[0,0,7]],'fill="#b3c8fb"')}
${poly([[-wall,-wall,height],[width,-wall,height],[width,0,height],[0,0,height],[0,depth,height],[-wall,depth,height]],'fill="#fff"')}
${poly([[width,0,-9],[width,-wall,-9],[width,-wall,height],[width,0,height]],'fill="#93aeee"')}${poly([[0,depth,-9],[-wall,depth,-9],[-wall,depth,height],[0,depth,height]],'fill="#b9ccfa"')}
</svg>`

const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:1024,height:1024}})
for(const [name,from,to] of [['icon','#4b86ff','#1338ab'],['icon-dark','#1c2c56','#070b18']]) {
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${draw(from,to)}`)
  await page.screenshot({path:`ios/Assets.xcassets/AppIcon.appiconset/${name}.png`})
}
await browser.close()

import {area,bounds,epsilon,inch,next} from './room.js'
import {grid} from './layout.js'

export const oak=Object.freeze({
  name:'Cody Falls Oak',brand:'STAINMASTER',item:'7893825',model:'LSM08-1856',
  width:7.13,length:46.5,thickness:6,wear:22,perBox:8,boxArea:18.39,
  gap:3/8,minLength:8,stagger:8
})
export const plankSize=`${oak.width}″ × ${oak.length}″`
export const layoutNote=floor=>`${floor.rows} rows · ${floor.angle.toFixed(1)}° to back wall · ${inch(oak.gap)} gap`

function trim(ring,distance) {
  const result=[]
  for(const [index,start] of ring.entries()) {
    const end=next(ring,index),from=distance(start),to=distance(end)
    if(from>=0) result.push(start)
    if(from*to<0) result.push(start.map((value,axis)=>value+(end[axis]-value)*from/(from-to)))
  }
  return result
}

function inset(model) {
  let ring=model.points
  for(const {start,end,width} of model.walls) {
    const normalX=(start[1]-end[1])/width,normalY=(end[0]-start[0])/width
    ring=trim(ring,([right,front])=>(right-start[0])*normalX+(front-start[1])*normalY-oak.gap)
  }
  return ring
}

function band(ring,axis,low,high) {
  const clipped=trim(trim(ring,point=>point[axis]-low),point=>high-point[axis])
  return clipped.map(point=>{
    const value=point[axis]
    const edge=Math.abs(value-low)<epsilon?low:Math.abs(value-high)<epsilon?high:value
    return axis===0?[edge,point[1]]:[point[0],edge]
  })
}

function rowSeams(row,start,end,previous) {
  if(end-start<=oak.length+epsilon) return []
  const maximum=row===2?oak.length/2:oak.length
  const choices=Math.floor((maximum-oak.minLength)*2)+1
  let best=[],score=-Infinity
  for(let attempt=0;attempt<choices;attempt++) {
    const offset=row===1?attempt:((row*row*13+row*31+attempt*29)%choices)
    const first=start+maximum-offset/2,seams=[]
    for(let joint=first;joint<end-epsilon;joint+=oak.length) seams.push(joint)
    const clearance=Math.min(end-seams.at(-1)-oak.minLength,
      ...seams.flatMap(joint=>previous.map(other=>Math.abs(joint-other)-oak.stagger)))
    if(clearance>=-epsilon) return seams
    if(clearance>score) {best=seams;score=clearance}
  }
  return best
}

// Every cut as a straight line across a full board, so both ends can be marked before cutting.
// Board coordinates run right toward the right wall and up away from the door side, finished side up.
export function boardCuts({board}) {
  const {ring,end,edge}=board,{length,width}=oak,cuts=[]
  for(const [index,start] of ring.entries()) {
    const stop=next(ring,index),run=stop[0]-start[0],rise=stop[1]-start[1]
    if(Math.hypot(run,rise)<1/16) continue
    const along=(axis,value)=>Math.abs(start[axis]-value)<.001&&Math.abs(stop[axis]-value)<.001
    if(along(0,0)||along(0,length)||along(1,0)||along(1,width)) continue
    const hits=[[0,0],[0,length],[1,0],[1,width]].flatMap(([axis,value])=>{
      const step=(value-start[axis])/(stop[axis]-start[axis])
      const point=[start[0]+run*step,start[1]+rise*step]
      return Number.isFinite(step)&&point[0]>-.001&&point[0]<length+.001&&point[1]>-.001&&point[1]<width+.001?[{step,point}]:[]
    }).sort((first,second)=>first.step-second.step)
    const marks=[hits[0],hits.at(-1)].map(({point:[x,y]})=>{
      const side=y>width-.001?'top':y<.001?'bottom':x<.001?'left':'right'
      const long=side==='top'||side==='bottom',near=1/32
      const corner=(x<near||x>length-near)&&(y<near||y>width-near)?`${y<near?'bottom':'top'} ${x<near?'left':'right'}`:null
      return {point:[x,y],side,corner,from:long?end:edge,distance:long?(end==='left'?x:length-x):edge==='bottom'?y:width-y}
    }).sort((first,second)=>['top','bottom','left','right'].indexOf(first.side)-['top','bottom','left','right'].indexOf(second.side))
    cuts.push({marks,size:Math.hypot(run,rise),angle:Math.atan2(Math.abs(rise),Math.abs(run))*180/Math.PI})
  }
  return cuts.sort((first,second)=>second.size-first.size)
}

export function flooring(model) {
  const {start,end,width}=model.walls[2]
  const alongX=(start[0]-end[0])/width,alongY=(start[1]-end[1])/width
  const local=([right,front])=>[(right-end[0])*alongX+(front-end[1])*alongY,(right-end[0])*alongY-(front-end[1])*alongX]
  const world=([run,depth])=>[end[0]+run*alongX+depth*alongY,end[1]+run*alongY-depth*alongX]
  const footprint=inset(model),ring=footprint.map(local),pieces=[]
  const {top,height}=bounds(ring)
  const balanced=grid(height,oak.width,true)
  const shift=balanced.length>2?Math.max(0,Math.min(balanced[1]-4,oak.width-balanced[1])):0
  const edges=balanced.map((edge,index)=>top+edge-(index&&index<balanced.length-1?shift:0))
  let previous=[],checkCuts=false
  for(let row=1;row<edges.length;row++) {
    const strip=band(ring,1,edges[row-1],edges[row])
    const span=bounds(strip),endRun=span.left+span.width
    const seams=rowSeams(row,span.left,endRun,previous)
    if(seams.some(joint=>previous.some(other=>Math.abs(joint-other)<oak.stagger-epsilon))) checkCuts=true
    previous=seams
    let from=span.left
    const base=row===1?edges[1]-oak.width:edges[row-1]
    for(const to of [...seams,endRun]) {
      const plank=band(strip,0,from,to)
      const size=bounds(plank),poly=[plank.map(world)]
      const cut=[plank.map(([run,depth])=>[run-size.left,depth-size.top])]
      if(size.width<oak.minLength-epsilon) checkCuts=true
      // Ends at a joint keep the factory end, so wall cuts come off the other one.
      const joined=from>span.left,origin=joined||to===endRun?from:to-oak.length
      const board={ring:plank.map(([run,depth])=>[run-origin,depth-base]),end:joined||to===endRun?'left':'right',edge:row===1?'top':'bottom'}
      pieces.push({id:`V${String(pieces.length+1).padStart(2,'0')}`,face:'V',row,poly,cut,board,...size,area:area([poly])})
      from=to
    }
  }
  const shape=[[footprint]],angle=Math.atan2(Math.abs(alongY),Math.abs(alongX))*180/Math.PI
  const face={id:'V',name:'Flooring',plan:true,box:model.box,outline:model.points,shape,gross:model.floor,net:area(shape),
    caption:'Back ↑  ·  brass line marks doorway',map:point=>[...point,0],pieces,world,threshold:[model.checks[1].end,model.checks[2].end]}
  return {face,rows:edges.length-1,angle,checkCuts}
}

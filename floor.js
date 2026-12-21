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
    for(const to of [...seams,endRun]) {
      const plank=band(strip,0,from,to)
      const size=bounds(plank),poly=[plank.map(world)]
      const cut=[plank.map(([run,depth])=>[run-size.left,depth-size.top])]
      if(size.width<oak.minLength-epsilon) checkCuts=true
      pieces.push({id:`V${String(pieces.length+1).padStart(2,'0')}`,face:'V',row,poly,cut,...size,area:area([poly])})
      from=to
    }
  }
  const shape=[[footprint]],angle=Math.atan2(Math.abs(alongY),Math.abs(alongX))*180/Math.PI
  const face={id:'V',name:'Flooring',plan:true,box:model.box,outline:model.points,shape,gross:model.floor,net:area(shape),
    caption:'Back ↑  ·  brass line marks doorway',map:point=>[...point,0],pieces,world,threshold:[model.checks[1].end,model.checks[2].end]}
  return {face,rows:edges.length-1,angle,checkCuts}
}

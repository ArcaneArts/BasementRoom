import boolean from 'polygon-clipping'

export const initial = {
  back: 131, left: 158, front: 91, right: 128, height: 94.75,
  leftAngle: 90, rightAngle: 90, frontAngle: 90,
  anchor: 'front', offset: 6, door: 35, head: 82.5, leaf: 81,
  beam: 83.5625, underside: 85.25, undersideDoor: 85.5, pipe: 91.5, buildUp: null,
  runX: null, runY: null, runWidth: null, runLength: null, angle: 0,
  mode: 'walls', plane: 'reference', level: 82, extend: true,
  stock: '48x96', orientation: 'Auto', module: '24x48', across: true,
  pack: 1, spare: 10, disabled: [], custom: [], access: [],
  // Front wall studs read off a tape in photos. Two entries 1.5 apart are a doubled stud, or one turned flat.
  supports: {F:[1.25,2.75,19.75,28.5,30,41.5,43,66.625]},
  existing: ['F','D'], spacing: 16, lumber: '2×4', stick: 96, topPlates: 2, kerf: 0.125,
  woodExtra: 10, headerType: '2×6', headerPlies: 2, treated: true, align: false, blocking: 0,
  prices:{},
  checks: [51, 6, 9.5, 203, 132, 163, 179], theme: 'System'
}
// Plans saved before the heights were remeasured still hold the first sketch's readings. Values the user changed stay.
export function upgrade(saved) {
  if('leaf' in saved) return saved
  const first={height:95,underside:82.5}
  const kept=Object.fromEntries(Object.entries(saved).filter(([key,value])=>first[key]!==value))
  return {...kept,supports:{...initial.supports,...saved.supports}}
}
export const names = ['Back wall','Right wall','Door wall','Front wall','Left wall']
export const corners = ['Back left','Back right','Right joint','Front joint','Front left']
export const codes = ['B','R','D','F','L']
export const epsilon = 1e-6
export const dist = (start,end) => Math.hypot(end[0]-start[0],end[1]-start[1])
export const next = (list,index) => list[(index+1)%list.length]
export const along = ([startX,startY],[endX,endY],distance) => {
  const ratio = distance / Math.hypot(endX-startX,endY-startY)
  return [startX+(endX-startX)*ratio,startY+(endY-startY)*ratio]
}
export const ray = ([startX,startY],length,angle) => [startX+length*Math.cos(angle*Math.PI/180),startY+length*Math.sin(angle*Math.PI/180)].map(value=>Math.round(value*1e9)/1e9)
export const rect = (width,height,left=0,top=0) => [[[left,top],[left+width,top],[left+width,top+height],[left,top+height]]]
export function bounds(points) {
  const horiz = points.map(point=>point[0]), vert = points.map(point=>point[1])
  const left = Math.min(...horiz), top = Math.min(...vert)
  return {left,top,width:Math.max(...horiz)-left,height:Math.max(...vert)-top}
}
export function area(polygons) {
  return polygons.reduce((sum,polygon)=>sum+polygon.reduce((total,ring,index)=>total+(index?-1:1)*Math.abs(ring.reduce((value,[horiz,vert],pos)=>{
    const [endX,endY] = next(ring,pos)
    return value+horiz*endY-vert*endX
  },0))/2,0),0)
}
export const clip = (shape,mask) => boolean.intersection(shape,mask)
export const exclude = (shape,mask) => boolean.difference(shape,mask)
export function readInches(text) {
  const value = String(text).trim().replace(/[″"]$/,'').trim()
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return Number(value)
  const match = value.match(/^(-)?(?:(\d+)[ -]+)?(\d+)\s*\/\s*(\d+)$/)
  if (!match || !Number(match[4])) throw Error('Use inches, for example 35.5 or 35 1/2.')
  return (match[1]?-1:1)*(Number(match[2]||0)+Number(match[3])/Number(match[4]))
}
export const num = value => String(Number(value.toFixed(3)))
export function inch(value) {
  if (value==null) return 'Unknown'
  const units = Math.round(Math.abs(value)*16)
  const whole = Math.floor(units/16)
  let fraction = units%16, denom = 16
  while(fraction && fraction%2===0) { fraction/=2; denom/=2 }
  return `${value<0?'−':''}${whole||!fraction?whole:''}${fraction?`${whole?' ':''}${fraction}/${denom}`:''}″`
}
export const feet = value => {
  const rounded = Math.round(value*16)/16
  return `${Math.floor(rounded/12)}′ ${inch(rounded%12)}`
}
export const square = value => `${(value/144).toFixed(1)} ft²`
export function room(config) {
  const {back,left,right,front,leftAngle,rightAngle,frontAngle,door,anchor,offset,height,head} = config
  const backLeft=[0,0], backRight=[back,0], frontLeft=ray(backLeft,left,leftAngle)
  const rightJoint=ray(backRight,right,180-rightAngle), frontJoint=ray(frontLeft,front,leftAngle-180+frontAngle)
  const points=[backLeft,backRight,rightJoint,frontJoint,frontLeft]
  const walls=points.map((start,index)=>{
    const end=next(points,index), after=next(points,index+1)
    if ((end[0]-start[0])*(after[1]-end[1])-(end[1]-start[1])*(after[0]-end[0])<=epsilon) throw Error('Keep a convex room with the door corner clipped. Check wall lengths and corner angles.')
    return {id:codes[index],name:names[index],start,end,width:dist(start,end),origin:corners[index],to:next(corners,index)}
  })
  const diagonal=walls[2].width
  const jamb=anchor==='front'?diagonal-offset-door:offset
  if (diagonal<door+offset-epsilon) throw Error(`Frame and offset exceed the ${inch(diagonal)} door wall. Shorten the offset or correct the wall lengths.`)
  if (head>height) throw Error('The frame is taller than the room.')
  const opening=rect(door,head,Math.max(0,jamb))
  const mid=along(rightJoint,frontJoint,jamb+door/2)
  const checks=[['Door wall',frontJoint,rightJoint],['Front return',frontJoint,along(rightJoint,frontJoint,jamb+door)],['Right return',rightJoint,along(rightJoint,frontJoint,jamb)],['Back right → front left',backRight,frontLeft],['Front left → right joint',frontLeft,rightJoint],['Back right → front joint',backRight,frontJoint],['Door midpoint? → back left',mid,backLeft]].map(([label,start,end],index)=>({label,start,end,actual:dist(start,end),observed:config.checks[index]}))
  return {points,walls,opening,mid,jamb,checks,diagonal,perimeter:walls.reduce((sum,wall)=>sum+wall.width,0),floor:area([[points]]),box:bounds(points)}
}

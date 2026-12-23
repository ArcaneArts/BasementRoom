import {area,along,bounds,clip,codes,dist,epsilon,exclude,initial,inch,ray,rect,room} from './room.js'
import {available,dims,formats,group} from './layout.js'
import {framing} from './wood.js'
import {budget,validateMaterials} from './materials.js'
import {flooring} from './floor.js'
import survey from './survey/survey.json' with {type:'json'}

const optional = ['buildUp','runX','runY','runWidth','runLength']
const choices={anchor:['front','right'],mode:['walls','drywall','tile'],plane:['reference','boxed','dropped'],orientation:['Auto','Horizontal','Vertical'],module:['24x24','24x48'],theme:['System','Light','Dark'],lumber:['2×4','2×6'],headerType:['2×4','2×6','2×8','2×10','2×12'],topPlates:[1,2],headerPlies:[1,2,3],stick:[96,108,120,144,168,192]}
function validate(config) {
  validateMaterials(config)
  for(const [key,defaultValue] of Object.entries(initial)) {
    const value=config[key]
    if(optional.includes(key)&&value===null) continue
    if(typeof defaultValue==='number'||defaultValue===null) {
      const min=['angle','runX','runY'].includes(key)?-600:['offset','spare','woodExtra','buildUp','kerf','blocking'].includes(key)?0:0.01
      const max=['spare','woodExtra'].includes(key)?100:600
      if(!Number.isFinite(value)||value<min||value>max) throw Error(`${key}: use a value between ${min} and ${max}.`)
    }
    if(typeof defaultValue==='boolean' && typeof value!=='boolean') throw Error(`Invalid ${key}.`)
    if(choices[key]&&!choices[key].includes(value)) throw Error(`Choose a supported ${key}.`)
    if(Array.isArray(defaultValue)&&!Array.isArray(value)) throw Error(`Invalid ${key} list.`)
  }
  if(config.spacing<4||config.kerf>1||!Number.isInteger(config.pack)) throw Error('Use at least 4″ spacing, a kerf up to 1″ and a whole pack size.')
  if(['leftAngle','rightAngle','frontAngle'].some(key=>config[key]<45||config[key]>135)) throw Error('Use inside corner angles from 45° to 135°.')
  if(config.checks.length!==7||config.checks.some(value=>!Number.isFinite(value)||value<0)) throw Error('Check distances must be positive or zero.')
  if(config.custom.length>20||new Set([...formats,...config.custom]).size!==formats.length+config.custom.length||config.custom.some(key=>!/^\d+(\.\d+)?x\d+(\.\d+)?$/.test(key)||dims(key).some(value=>value<12||value>300)||dims(key)[0]>dims(key)[1])) throw Error('Use a unique size, 12–300 inches per side, up to 20 custom sizes.')
  if(!available(config).includes(config.stock)) throw Error('Select another sheet before disabling this size.')
  if(!config.supports||typeof config.supports!=='object'||config.access.length>50||config.existing.some(id=>!codes.includes(id))) throw Error('Check the framing or access details.')
}

// Distances from the front wall's studs come from the scan. A list follows an edge that bends: [from front left, distance].
const edge=side=>Array.isArray(side)?side:[[0,side]]
function overhead(model,config) {
  const {start,end,width}=model.walls[3],reach=600
  const inward=([fromLeft,distance])=>{
    const [horiz,vert]=along(start,end,width-fromLeft)
    return [horiz-(end[1]-start[1])/width*distance,vert+(end[0]-start[0])/width*distance]
  }
  const path=side=>{const points=edge(side);return [[-reach,points[0][1]],...points,[width+reach,points.at(-1)[1]]].map(inward)}
  const under={beam:config.beam,duct:Math.min(config.underside,config.undersideDoor),pipe:config.pipe}
  return survey.overhead.map(({rise,...item})=>{
    const strip=[...path(item.near),...path(item.far).reverse()]
    return {...item,far:edge(item.far)[0][1],bottom:under[item.id],top:rise?Math.min(config.height,under[item.id]+rise):config.height,poly:clip([model.points],[strip])}
  })
}

// A box around the beam, duct and pipes with an inch to spare on each side.
export function scanBox(config) {
  const sides=key=>survey.overhead.flatMap(item=>edge(item[key]).map(point=>point[1]))
  const near=Math.min(...sides('near'))-1,far=Math.max(...sides('far'))+1
  return {runX:0,runY:config.left-far,runLength:config.back,runWidth:far-near,angle:0}
}

function duct(model,config) {
  const measured=[config.runX,config.runY,config.runLength,config.runWidth].every(Number.isFinite)
  const above=overhead(model,config),start=[config.runX,config.runY],{angle,runWidth:width}=config
  const end=measured&&ray(start,config.runLength,angle)
  const footprint=measured?clip([model.points],[[start,end,ray(end,width,angle+90),ray(start,width,angle+90)]]):above.flatMap(item=>item.poly)
  if(measured&&!footprint.length) throw Error('The duct misses the room. Check its start point and direction.')
  const lowest=above[0].bottom<=above[1].bottom?above[0]:above[1],bottom=lowest.bottom-(config.buildUp??0)
  const ready=measured && config.buildUp!==null
  const boxed=config.mode!=='walls' && config.plane==='boxed' && ready
  const dropped=config.mode!=='walls' && config.plane==='dropped'
  if(bottom<=0||bottom>=config.height) throw Error('The beam and duct finish must be above the floor and below the ceiling.')
  if(dropped&&config.level>=config.height) throw Error('Choose a finish level below the main ceiling.')
  const alerts=[]
  if(!measured) alerts.push('Beam, duct and pipe heights are measured. Their distances from the front wall come from the scan, give or take an inch.')
  if(config.buildUp===null) alerts.push(`Add finish thickness below the ${lowest.name.toLowerCase()}.`)
  if(!ready && config.plane==='boxed' && config.mode!=='walls') alerts.push('Missing box measurements. Counts exclude the box.')
  if(config.mode!=='walls'&&!boxed&&!dropped) alerts.push('A ceiling on the joists runs into the beam, duct and pipes.')
  if(boxed&&config.pipe<config.height) alerts.push(`The pipes hang ${inch(config.height-config.pipe)} below the joists. Keep them inside the box.`)
  if(dropped) {
    const gap=bottom-config.level
    alerts.push(`${lowest.name} clearance ${inch(gap)}. ${gap<=0?`Finish conflicts with the ${lowest.name.toLowerCase()}.`:'Verify clearance for the entire suspension or framing system.'}`)
  }
  const doorGap=(dropped?config.level:bottom)-config.leaf,bare=!dropped&&config.buildUp===null
  alerts.push(`${inch(doorGap)} between the top of the door and the ${dropped?'ceiling':bare?lowest.name.toLowerCase():'box'}. ${doorGap<=0?'Check for interference before cutting.':bare?'Framing plus drywall has to be thinner than that, or the door will hit it.':'Swing the door to confirm.'}`)
  return {above,doorGap,footprint,measured,boxed,dropped,bottom,ready,alerts}
}

function surface(data,config) {
  let shape=data.shape
  const access=config.access.filter(item=>item.face===data.id).map(item=>{
    const {left,top,width,height}=item
    if(![left,top,width,height].every(Number.isFinite)||width<=0||height<=0||typeof item.label!=='string') throw Error('Enter a label, position and positive access size.')
    const cut=rect(width,height,left,top)
    if(Math.abs(area(clip(shape,cut))-width*height)>epsilon) throw Error(`${item.label} must fit on ${data.name} without crossing other openings. Check access locations.`)
    shape=exclude(shape,cut)
    return {...item,shape:cut}
  })
  const net=area(shape)
  if(net<epsilon) throw Error(`No exposed area remains on ${data.name}.`)
  return {...data,shape,net,access,box:data.box??bounds(data.shape.flat(2)),caption:data.caption??`${data.origin} → ${data.to}  ·  floor up`}
}

function wallFace(wall,height,config,model,box) {
  const {width,id,start,end}=wall
  const opening=id==='D'?model.opening:null
  const whole=rect(width,height)
  let shape=opening?exclude(whole,opening):[whole]
  if(box.contact) {
    const [from,to]=box.contact
    shape=exclude(shape,rect(to-from,config.height-box.bottom,from,box.bottom))
  }
  const supports=config.supports[id]??[]
  if(!Array.isArray(supports)||supports.some(position=>!Number.isFinite(position)||position<=0||position>=width)) throw Error(`Support positions must fall inside ${wall.name}.`)
  return surface({...wall,height,box:bounds(whole[0]),up:true,opening,door:config.door,head:config.head,shape,gross:width*height,supports:[...supports].sort((first,second)=>first-second),map:([horiz,vert])=>[...along(start,end,horiz),vert]},config)
}

export function surfaces(config) {
  validate(config)
  const model=room(config),run=duct(model,config)
  const {boxed,dropped,footprint,bottom}=run
  const level=dropped?config.level:config.height
  const envelope=[model.points],contacts={},soffit=[]
  if(boxed) {
    const outline=footprint[0][0],height=config.height-bottom
    soffit.push(surface({id:'U',name:'Soffit underside',shape:footprint,plan:true,outline:outline.slice(0,-1),caption:'Back ↑  ·  plan coordinates',gross:area(footprint),map:point=>[...point,bottom]},config))
    for(let index=1;index<outline.length;index++) {
      const start=outline[index-1],end=outline[index],width=dist(start,end)
      if(width<epsilon) continue
      const touching=model.walls.find(wall=>[start,end].every(point=>Math.abs(dist(wall.start,point)+dist(point,wall.end)-wall.width)<epsilon))
      if(touching) {
        contacts[touching.id]=[dist(touching.start,start),dist(touching.start,end)].sort((first,second)=>first-second)
      } else {
        const id=`J${soffit.length}`
        soffit.push(surface({id,name:`Soffit side ${soffit.length}`,up:true,shape:[rect(width,height)],start,end,height,width,base:bottom,caption:`${inch(bottom)} above floor  ·  left to right`,gross:width*height,map:([horiz,vert])=>[...along(start,end,horiz),bottom+vert]},config))
      }
    }
  }
  const walls=model.walls.map(wall=>wallFace(wall,dropped&&!config.extend?level:config.height,config,model,{bottom,contact:contacts[wall.id]}))
  const wood=framing(config,model)
  for(const wall of walls) if(config.align&&!wall.supports.length) wall.supports=wood.frames[wall.id].centers
  const ceiling=surface({id:'C',name:'Ceiling',plan:true,outline:model.points,box:model.box,shape:boxed?exclude(envelope,footprint):[envelope],gross:model.floor,caption:'Back ↑  ·  viewed from above',map:point=>[...point,level]},config)
  for(const item of config.access) if(![...codes,'C','U'].includes(item.face)) throw Error('Unknown access surface.')
  return {model,run,walls,ceiling,soffit,level,wood}
}

export function estimate(data,config,key=config.stock) {
  const {walls,ceiling,soffit}=data
  const groups=[group(walls,key,'S',config)]
  if(config.mode!=='walls') groups.push(config.mode==='tile'?group([ceiling],config.module,'T',config,true):group([ceiling],key,'C',config))
  if(soffit.length) groups.push(group(soffit,key,'J',config))
  const faces=groups.flatMap(group=>group.faces)
  const board=groups.filter(group=>!group.tile)
  const sum=field=>board.reduce((total,group)=>total+group[field],0)
  return {key,groups,faces,sheets:groups.flatMap(group=>group.sheets),buy:sum('buy'),count:sum('count'),parts:sum('parts'),coverage:sum('coverage'),scrap:sum('scrap'),purchased:sum('purchased')}
}

export function plan(config) {
  const data=surfaces(config)
  const result={...data,...estimate(data,config),floor:flooring(data.model)}
  return {...result,budget:budget(result,config)}
}

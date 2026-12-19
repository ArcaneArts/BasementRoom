import {area,along,bounds,clip,codes,dist,epsilon,exclude,initial,inch,ray,rect,room} from './room.js'
import {available,dims,formats,group} from './layout.js'
import {framing} from './wood.js'
import {flooring,budget,validateMaterials} from './materials.js'

const optional = ['beam','buildUp','runX','runY','runWidth','runLength','boxArea','plankWidth','plankLength','planksPerBox']
const choices={anchor:['front','right'],mode:['walls','drywall','tile'],plane:['reference','boxed','dropped'],orientation:['Auto','Horizontal','Vertical'],module:['24x24','24x48'],theme:['System','Light','Dark'],lumber:['2×4','2×6'],headerType:['2×4','2×6','2×8','2×10','2×12'],topPlates:[1,2],headerPlies:[1,2,3],stick:[96,108,120,144,168,192]}
function validate(config) {
  validateMaterials(config)
  if(!['box','area','plank'].includes(config.floorUnit)) throw Error('Choose a price per box, square foot or plank.')
  for(const [key,defaultValue] of Object.entries(initial)) {
    const value=config[key]
    if(optional.includes(key)&&value===null) continue
    if(typeof defaultValue==='number'||defaultValue===null) {
      const min=['angle','runX','runY'].includes(key)?-600:['offset','spare','woodExtra','buildUp','kerf','drop','blocking','owned','floorWaste'].includes(key)?0:0.01
      const max=['spare','woodExtra','floorWaste'].includes(key)?100:600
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

function duct(model,config) {
  const measured=[config.runX,config.runY,config.runLength,config.runWidth].every(Number.isFinite)
  const start=measured?[config.runX,config.runY]:[model.box.left,model.box.top+model.box.height*.78]
  const angle=measured?config.angle:0
  const end=ray(start,measured?config.runLength:model.box.width,angle)
  const width=measured?config.runWidth:model.box.height*.14
  const footprint=clip([model.points],[[start,end,ray(end,width,angle+90),ray(start,width,angle+90)]])
  if(measured&&!footprint.length) throw Error('The duct misses the room. Check its start point and direction.')
  const bottom=config.underside-(config.buildUp??0)
  const ready=measured && config.buildUp!==null
  const boxed=config.mode!=='walls' && config.plane==='boxed' && ready
  const dropped=config.mode!=='walls' && config.plane==='dropped'
  if(bottom<=0||bottom>=config.height) throw Error('The duct finish must be above the floor and below the ceiling.')
  if(dropped&&config.level>=config.height) throw Error('Choose a finish level below the main ceiling.')
  const alerts=[]
  if(!measured) alerts.push('Duct position and size unknown. Dashed outline is illustrative.')
  if(config.buildUp===null) alerts.push('Measure the finish below the duct. No build-up included yet.')
  if(config.beam!==null && Math.abs(config.beam-config.drop-config.underside)>.125) alerts.push(`Beam minus drop gives ${inch(config.beam-config.drop)}, not ${inch(config.underside)}. Using the duct underside reading.`)
  if(!ready && config.plane==='boxed' && config.mode!=='walls') alerts.push('Box excluded until all duct measurements are entered. Showing full-height reference quantities.')
  if(config.mode!=='walls'&&!boxed&&!dropped) alerts.push('Full ceiling reference only. The duct intersects this plane.')
  if(dropped) {
    const gap=bottom-config.level
    alerts.push(`Duct clearance ${inch(gap)}. ${gap<=0?'Finish conflicts with duct.':'Verify clearance for the entire suspension or framing system.'}`)
  }
  const doorGap=(dropped?config.level:bottom)-config.head
  alerts.push(`At the entry: ${inch(doorGap)} ${dropped?'ceiling':'duct'} clearance above frame${doorGap<=0?'. Check interference before cutting.':'. Confirm the run and trim.'}`)
  return {footprint,measured,boxed,dropped,bottom,ready,alerts}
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
  const result={...data,...estimate(data,config),floor:flooring(data.model,config)}
  return {...result,budget:budget(result,config)}
}

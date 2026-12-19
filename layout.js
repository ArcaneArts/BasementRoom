import {area,bounds,clip,epsilon,rect,inch,num} from './room.js'

const lengths=[96,108,120,144,168,192]
export const formats=[48,54].flatMap(width=>lengths.map(length=>`${width}x${length}`))
export const dims = key => key.split('x').map(Number)
export const format = key => dims(key).map(value=>value%12===0?`${value/12}′`:inch(value)).join(' × ')
export const available = config => [...formats,...config.custom].filter(key=>!config.disabled.includes(key))
export function grid(length,step,balanced=false,supports=[]) {
  const result=[0]
  if (balanced && length>step && length%step>epsilon && step-length%step>epsilon) result.push((step+length%step)/2)
  while(length-result.at(-1)>step+epsilon) {
    const from=result.at(-1)
    const seam=supports.filter(position=>position>from+epsilon && position<=from+step+epsilon).at(-1)
    result.push(seam??from+step)
  }
  result.push(length)
  return result
}
function subdivisions(from,to,size) {
  return grid(to-from,size).map(value=>value+from)
}
export function divide(face,width,height,tile=false) {
  const {box}=face
  const parts=[]
  const columns=grid(box.width,width,tile,face.supports).map(value=>value+box.left)
  const rows=grid(box.height,height,tile).map(value=>value+box.top)
  let unsupported=false
  function section(horizontal,vertical) {
    for(let col=1;col<horizontal.length;col++) {
      const left=horizontal[col-1],wide=horizontal[col]-left
      if(face.supports?.length && col>1 && !face.supports.some(position=>Math.abs(position-left)<epsilon)) unsupported=true
      for(let row=1;row<vertical.length;row++) {
        const top=vertical[row-1],tall=vertical[row]-top
        if(wide<epsilon || tall<epsilon) continue
        for(const poly of clip(face.shape,rect(wide,tall,left,top))) {
          const coverage=area([poly])
          if (coverage<epsilon) continue
          parts.push({id:`${face.id}${String(parts.length+1).padStart(2,'0')}`,face:face.id,poly,...bounds(poly[0]),area:coverage})
        }
      }
    }
  }
  if(face.opening && !face.supports?.length) {
    const {left,width:span,height:head}=bounds(face.opening[0])
    section(subdivisions(0,left,width),rows)
    if (head<box.height) section(subdivisions(left,left+span,width),subdivisions(head,box.height,height))
    section(subdivisions(left+span,box.width,width),rows)
  } else section(columns,rows)
  return {...face,pieces:parts,unsupported,orientation:width>height?'Horizontal':'Vertical'}
}

function subtract(free,used) {
  const spaces=[]
  for(const space of free) {
    if(space.right<=used.left+epsilon || space.bottom<=used.top+epsilon || space.left>=used.right-epsilon || space.top>=used.bottom-epsilon) {
      spaces.push(space)
      continue
    }
    if (used.left>space.left+epsilon) spaces.push({...space,right:used.left})
    if (used.top>space.top+epsilon) spaces.push({...space,bottom:used.top})
    if (used.right<space.right-epsilon) spaces.push({...space,left:used.right})
    if (used.bottom<space.bottom-epsilon) spaces.push({...space,top:used.bottom})
  }
  return spaces.filter((inner,index)=>!spaces.some((outer,other)=>other!==index && outer.left<=inner.left && outer.top<=inner.top && outer.right>=inner.right && outer.bottom>=inner.bottom && (other<index || outer.right-outer.left+outer.bottom-outer.top>inner.right-inner.left+inner.bottom-inner.top+epsilon)))
}
function position(piece,sheet,spot,rotate,up) {
  const {left,top}=spot
  const cut=piece.poly.map(ring=>ring.map(([horiz,vert])=>{
    const localX=horiz-piece.left, localY=up?piece.height-(vert-piece.top):vert-piece.top
    return rotate?[left+piece.height-localY,top+localX]:[left+localX,top+localY]
  }))
  const placed={...piece,sheet:sheet.id,cut,rotate,cutBox:bounds(cut[0])}
  sheet.pieces.push(placed)
  sheet.used+=piece.area
  const {width,height}=placed.cutBox
  sheet.free=subtract(sheet.free,{left,top,right:left+width,bottom:top+height})
  return placed
}
export function pack(faces,key,prefix='S',isTile=false,strategy=0) {
  const [width,height]=dims(key),sheets=[]
  const up=Object.fromEntries(faces.map(face=>[face.id,face.up]))
  const weight=piece=>strategy===0?piece.width*piece.height:Math.max(piece.width,piece.height)
  const parts=faces.flatMap(face=>face.pieces).sort((first,second)=>weight(second)-weight(first)||second.area-first.area)
  const placed=new Map()
  for(const part of parts) {
    let best=null
    function consider(sheet) {
      for(const spot of sheet.free) for(const rotate of [false,true]) {
        const slackX=spot.right-spot.left-(rotate?part.height:part.width)
        const slackY=spot.bottom-spot.top-(rotate?part.width:part.height)
        if(Math.min(slackX,slackY)<-epsilon) continue
        const score=Math.min(slackX,slackY)*1000+Math.max(slackX,slackY)
        if(!best||score<best.score-epsilon) best={sheet,spot,rotate,score}
      }
    }
    if(!isTile) sheets.forEach(consider)
    if(!best) {
      const id=prefix+String(sheets.length+1).padStart(2,'0')
      const sheet={id,name:`${isTile?'Tile':'Sheet'} ${id}`,key,box:bounds(rect(width,height)[0]),pieces:[],free:[{left:0,top:0,right:width,bottom:height}],used:0,caption:`${inch(width)} × ${inch(height)} • top left origin`}
      sheets.push(sheet)
      consider(sheet)
    }
    if(!best) throw Error(`${part.id} is larger than the selected stock.`)
    placed.set(part.id,position(part,best.sheet,best.spot,best.rotate,up[part.face]))
  }
  return {sheets,faces:faces.map(face=>({...face,pieces:face.pieces.map(part=>placed.get(part.id))}))}
}
export function group(faces,key,prefix,config,tile=false) {
  const [width,length]=dims(key)
  const options=tile?[config.across?'Horizontal':'Vertical']:config.orientation==='Auto'?['Vertical','Horizontal','Mixed']:[config.orientation]
  const layouts=faces.map(face=>{
    const vertical=divide(face,width,length,tile),horizontal=divide(face,length,width,tile)
    const penalty=layout=>layout.pieces.length+layout.pieces.filter(part=>Math.min(part.width,part.height)<5).length*.5+(layout.unsupported?100:0)
    return {Vertical:vertical,Horizontal:horizontal,Mixed:penalty(vertical)<=penalty(horizontal)?vertical:horizontal}
  })
  let best
  for(const option of options) {
    const targets=layouts.map(layout=>layout[option])
    for(const strategy of (tile?[0]:[0,1])) {
      const result=pack(targets,key,prefix,tile,strategy)
      const count=result.sheets.length
      const cuts=result.sheets.flatMap(sheet=>sheet.pieces)
      const score=count*1000+cuts.length+cuts.filter(part=>Math.min(part.width,part.height)<5).length*.5+targets.filter(face=>face.unsupported).length*1e6
      if(best && best.score<=score) continue
      const coverage=cuts.reduce((sum,piece)=>sum+piece.area,0),unit=width*length
      const full=cuts.filter(piece=>Math.abs(piece.area-unit)<epsilon).length
      const extra=Math.ceil(count*config.spare/100-epsilon),packSize=tile?config.pack:1
      const buy=Math.ceil((count+extra)/packSize)*packSize
      best={...result,key,prefix,tile,option,score,count,full,coverage,buy,extra,packSize,unit,parts:cuts.length,minimum:Math.ceil(coverage/unit-epsilon),scrap:count*unit-coverage,purchased:buy*unit}
    }
  }
  return best
}
export const describe = group => `${group.buy} ${group.tile?'tiles':'sheets'} · ${format(group.key)} · ${group.count} laid out + ${group.extra} spare${group.packSize>1?` · ${group.buy/group.packSize} packs of ${group.packSize}`:''}`
export const precision = piece=>[piece.width,piece.height].map(num).join(' × ')+' in'

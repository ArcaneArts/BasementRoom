import React,{useId} from 'react'
import {along,area,bounds,clip,dist,inch,next,rect,square,num} from './room.js'

export const pathOf = (polygons,map=point=>point) => polygons.flatMap(polygon=>polygon.map(ring=>'M'+ring.map(map).join('L')+'Z')).join('')
export const line = (start,end) => `M${start}L${end}`
export const center = points => {
  const box=bounds(points)
  return [box.left+box.width/2,box.top+box.height/2]
}
export function labelPoint(poly,width,height) {
  const span=bounds(poly[0])
  for(const [across,down] of [[.5,.5],[.5,.25],[.5,.75],[.25,.5],[.75,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]]) {
    const horiz=span.left+span.width*across,vert=span.top+span.height*down
    const label=rect(width,height,horiz-width/2,vert-height/2)
    if(Math.abs(area(clip(poly,label))-width*height)<.001) return [horiz,vert]
  }
  return null
}
// `datum` is the end shared with longer measurements. Its line continues past this one, so a narrow label moves clear of it.
export function Measure({start,end,offset,label,active=false,size=13,datum}) {
  const length=dist(start,end)
  if(length<1) return null
  const angle=Math.atan2(end[1]-start[1],end[0]-start[0])*180/Math.PI
  const side=Math.sign(offset)
  const flip=Math.abs(angle)>90.1,clear=label.length*size*.3+6
  const middle=datum==='start'?Math.max(length/2,clear):datum==='end'?Math.min(length/2,length-clear):length/2
  return <g transform={`translate(${start}) rotate(${angle})`} className={'measure'+(active?' marked':'')}>
    <path d={`M0 ${side*4}V${offset+5*side} M${length} ${side*4}V${offset+5*side} M0 ${offset}H${length} M-4 ${offset+4}l8 -8 M${length-4} ${offset+4}l8 -8`}/>
    <text transform={`translate(${middle} ${offset+side*size*1.05}) rotate(${flip?180:0})`} fontSize={size}>{label}</text>
  </g>
}

export function Plan({model,focus,check,pick,compact=false}) {
  const {box,walls,checks,points,opening,jamb,mid}=model
  const side=compact?340:520, pad=compact?54:70
  const scale=(side-2*pad)/Math.max(box.width,box.height)
  const width=box.width*scale+pad*2, height=box.height*scale+pad*2
  const project=([horiz,vert])=>[(horiz-box.left)*scale+pad,(vert-box.top)*scale+pad]
  const {start,end}=walls[2], door=opening[0][1][0]-jamb
  const hinge=along(start,end,jamb), tip=along(start,end,jamb+door)
  const open=[hinge[0]-(tip[1]-hinge[1]),hinge[1]+tip[0]-hinge[0]]
  const selected=checks[check]
  return <svg className="draft" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Floor plan. Back at top, entry at lower right.">
    <path d={pathOf([[points]],project)} className="paper"/>
    {walls.map((wall,index)=>{
      const from=project(wall.start),to=project(wall.end)
      const marked=focus===wall.id && !selected
      return <g key={wall.id} className={pick?'clickable':''} onClick={()=>pick?.(wall.id)}>
        <path d={index===2?line(from,project(hinge))+line(project(tip),to):line(from,to)} fill="none" stroke={marked?'var(--blue)':'currentColor'} strokeWidth="6" strokeLinecap="square"/>
        <Measure start={from} end={to} offset={-23} label={inch(wall.width)} active={marked} size={compact?17:16}/>
        <path stroke="transparent" strokeWidth="33" d={line(from,to)}/>
        <text x={from[0]} y={from[1]} className="vertex">{['A','B','C','D','E'][index]}</text>
      </g>
    })}
    <path d={line(project(hinge),project(open))} stroke="currentColor" strokeWidth="2"/>
    <path d={`M${project(open)} A${door*scale} ${door*scale} 0 0 0 ${project(tip)}`} fill="none" stroke="currentColor" strokeDasharray="4 3"/>
    {!selected && <g className="planInfo"><text x={width/2} y={height/2-10}>Floor area</text><text x={width/2} y={height/2+12}>{square(model.floor)}</text><text x={project(mid)[0]-12} y={project(mid)[1]-15} fontSize="11">{inch(door)}</text></g>}
    {selected && <g className="marked"><path d={line(project(selected.start),project(selected.end))} stroke="currentColor" strokeDasharray="5 3" strokeWidth="2"/>{[selected.start,selected.end].map((point,index)=><circle key={index} cx={project(point)[0]} cy={project(point)[1]} r="5" fill="currentColor"/>)}</g>}
  </svg>
}

// Beam, duct and pipes seen end on, with the front wall at the left.
export function Overhead({run,config}) {
  const {above,bottom}=run,scale=4.6,left=30,low=79,floor=(config.height-low)*scale+16
  const at=(across,up)=>[left+across*scale,16+(config.height-up)*scale]
  const levels=[['Joists',config.height],['Pipes',config.pipe],['Duct',above[1].bottom],['Beam',above[0].bottom],['Door top',config.leaf]]
  const spots=levels.map(([,up])=>at(0,up)[1])
  for(let index=1;index<spots.length;index++)spots[index]=Math.max(spots[index],spots[index-1]+15)
  return <svg className="draft overhead" viewBox={`0 0 ${left+66*4.6+130} ${floor+12}`} role="img" aria-label="Beam, duct and pipes from the end">
    <path d={line(at(0,config.height),at(63,config.height))} className="joist"/>
    <path d={line(at(0,config.height),[left,floor])} className="joist"/>
    <path d={line(at(0,config.leaf),at(63,config.leaf))} className="leaf"/>
    {config.buildUp!==null&&<path d={line(at(0,bottom),at(63,bottom))} className="finish"/>}
    {above.map(item=>{
      const [x,y]=at(item.near,item.top),wide=(item.far-item.near)*scale,tall=(item.top-item.bottom)*scale,middle=x+wide/2
      if(item.id==='beam')return <path key={item.id} className="steel" d={`M${x} ${y}h${wide}v3H${middle+1.5}V${y+tall-3}H${x+wide}v3H${x}v-3H${middle-1.5}V${y+3}H${x}Z`}/>
      if(item.id==='pipe')return <g key={item.id} className="steel"><circle cx={x+4} cy={at(0,item.bottom)[1]-4} r="4"/><circle cx={x+wide-3} cy={at(0,config.height)[1]+5} r="3"/></g>
      return <g key={item.id} className="metal"><rect x={x} y={y} width={wide} height={tall}/><text x={middle} y={y+tall/2}>Duct</text></g>
    })}
    {levels.map(([name,up],index)=><g key={name}><path d={`M${at(63,up)}h8L${at(66,0)[0]+4} ${spots[index]}h4`} className="lead"/><text className="level" x={at(66,0)[0]+11} y={spots[index]}>{name} {inch(up)}</text></g>)}
    <text transform={`translate(${left-14} ${(16+floor)/2}) rotate(-90)`}>Front wall</text>
  </svg>
}

const browns=['#684b3b','#735343','#614537','#785949','#604536','#725446','#694e3e','#80614e','#674b3d','#5a4033','#775745']
export function Planks({face,project,selected,pick}) {
  const grain=useId()
  const origin=project(face.world([0,0]))
  const delta=point=>project(face.world(point)).map((coord,axis)=>coord-origin[axis])
  const matrix=[...delta([1,0]),...delta([0,1]),...origin]
  return <>
    <defs><pattern id={grain} width="76" height="23" patternUnits="userSpaceOnUse" patternTransform={`matrix(${matrix.join(' ')})`}>
      <path fill="none" stroke="#fbd6a8" strokeWidth=".32" opacity=".24" d="M0 2C16 2 27 1 41 2S67 2 76 2M6 4Q21 3 29 4T56 4M18 6C30 7 30 4 39 5S52 7 64 6M0 13C30 13 31 10 56 12L76 13M3 16Q32 15 48 16M28 20Q49 20 55 19T75 20"/>
      <path fill="none" stroke="#281408" strokeWidth=".38" opacity=".32" d="M0 9C27 9 31 6 37 6S48 10 76 9M24 9Q37 5 48 9Q32 8 24 9M4 10Q20 11 31 10T72 11M0 18C11 18 17 16 37 18S65 18 76 18M12 22Q22 21 35 22M49 15L73 16"/>
    </pattern></defs>
    <g className="planks" strokeLinejoin="round">{face.pieces.map((piece,index)=>{
    const active=piece.id===selected
    return <path key={piece.id} className={(pick?'clickable ':'')+(active?'chosen':'')} role={pick?'button':undefined} aria-label={pick?`Plank ${piece.id}`:undefined}
      onClick={pick?()=>pick(piece):undefined} d={pathOf([piece.poly],project)} fill={active?'#538bfa':browns[(index*7+piece.row*3)%browns.length]}
      stroke={active?'#124ccc':'#301f17'} strokeWidth={active?2:.75} vectorEffect="non-scaling-stroke"/>
    })}</g>
    <g pointerEvents="none"><path d={pathOf(face.shape,project)} fill={`url(#${grain})`}/>
      <path d={line(...face.threshold.map(project))} stroke="#d4a359" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
    </g>
  </>
}

export function Outline({face,selected,pick,small=false,stock=false,ghost=null,above=null}) {
  const waste=useId()
  const {box,pieces}=face
  const pad=small?12:64, side=small?300:500
  const scale=(side-pad*2)/Math.max(box.width,box.height)
  const width=box.width*scale+pad*2,height=box.height*scale+pad*2
  const project=([horiz,vert])=>[(horiz-box.left)*scale+pad,(face.up?box.height-vert+box.top:vert-box.top)*scale+pad]
  return <svg className="draft" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={face.name+' cutting diagram'}>
    {stock && <><defs><pattern id={waste} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="var(--sub)" opacity=".35"/></pattern></defs>
      <rect x={pad} y={pad} width={width-pad*2} height={height-pad*2} fill={`url(#${waste})`} stroke="currentColor"/></>}
    {!pieces.length&&face.shape&&<path d={pathOf(face.shape,project)} fill="var(--selection)" stroke="var(--blue)" fillRule="evenodd"/>}
    {face.id==='V'?<Planks {...{face,project,selected,pick}}/>:pieces.map((piece,index)=>{
      const poly=stock?piece.cut:piece.poly
      const points=poly[0].map(project), span=bounds(points)
      const active=selected===piece.id, rotate=span.width<43 && span.height>44
      const size=stock?piece.cutBox:piece
      const irregular=piece.area<size.width*size.height-.00001
      const anchor=irregular?labelPoint(poly.map(ring=>ring.map(project)),rotate?20:40,rotate?40:20):center(points)
      const dimensions=`${inch(size.width)} × ${inch(size.height)}`
      const hasRoom=!irregular && span.width>dimensions.length*8+10 && span.height>54 && !small
      return <g key={piece.id} className={'panel '+(active?'chosen':index%2?'odd':'')+(pick?' clickable':'')} onClick={()=>pick?.(piece)}>
        <path d={pathOf([poly],project)} fillRule="evenodd"/>
        {anchor && Math.min(span.width,span.height)>(small?23:16) && Math.max(span.width,span.height)>40 && <text transform={`translate(${anchor[0]} ${anchor[1]-(hasRoom?9:0)}) rotate(${rotate?-90:0})`} fontSize={small?16:17}>{piece.id}{hasRoom&&<tspan fontSize="13" x="0" dy="19">{dimensions}</tspan>}</text>}
      </g>
    })}
    {face.supports?.map(position=><path key={position} d={line(project([position,0]),project([position,box.height]))} stroke="var(--blue)" strokeDasharray="4 4" pointerEvents="none"/>)}
    {face.opening && <g className="planInfo" transform={`translate(${center(face.opening[0].map(project))})`}><text y="-9">Door</text><text y="10">{inch(face.door)} × {inch(face.head)}</text></g>}
    {ghost && <path d={pathOf(ghost,project)} className="ghost"/>}
    {above?.filter(item=>item.poly.length).map(item=>{
      const points=item.poly[0][0].map(project),{left,top,width:wide,height:tall}=bounds(points)
      return <g key={item.id} className="above"><path d={pathOf(item.poly,project)} className="ghost"/><text className="origin" x={left+Math.min(wide/2,box.width*scale*.35)} y={top+tall/2}>{item.name}</text></g>
    })}
    {face.access?.map((item,index)=><path key={index} className="ghost" d={pathOf([item.shape],project)}/>)}
    {!small && <><Measure start={[pad,pad]} end={[width-pad,pad]} offset={-22} label={inch(box.width)} size={16}/><Measure start={[pad,height-pad]} end={[pad,pad]} offset={-22} label={inch(box.height)} size={16}/>
      {face.plan && face.outline.map((start,index)=>{
        const end=next(face.outline,index)
        if (Math.abs(start[0]-end[0])<.001||Math.abs(start[1]-end[1])<.001) return null
        return <Measure key={index} start={project(start)} end={project(end)} offset={-18} label={inch(dist(start,end))}/>
      })}
      <text x={width/2} y={height-pad+28} className="origin">{face.caption}</text></>}
  </svg>
}

export function vertices(poly) {
  return poly.map(ring=>ring.slice(0,dist(ring[0],ring.at(-1))<1e-6?-1:undefined).map(point=>`(${point.map(num).join(', ')})`).join(' → ')).join(' / opening: ')
}

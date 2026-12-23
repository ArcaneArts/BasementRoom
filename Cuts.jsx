import React,{useId} from 'react'
import {bounds,dist,inch,next} from './room.js'
import {boardCuts,oak} from './floor.js'
import {plateNote,sticks,wallName} from './wood.js'
import {Measure,center,labelPoint,line,pathOf} from './Drawing.jsx'

const degrees=value=>`${Number(value.toFixed(1))}°`
export function BoardDiagram({piece}) {
  const waste=useId(),cuts=boardCuts(piece),{ring}=piece.board
  const padX=36,scale=(360-padX*2)/oak.length,right=360-padX,tall=oak.width*scale
  const marks=side=>[...new Map(cuts.flatMap(cut=>cut.marks).filter(mark=>mark.side===side&&!mark.corner).map(mark=>[inch(mark.distance),mark])).values()].sort((first,second)=>first.distance-second.distance)
  const above=marks('top'),below=marks('bottom'),gap=28
  const top=14+above.length*gap,bottom=top+tall
  const project=([x,y])=>[padX+x*scale,bottom-y*scale]
  const spots=[]
  const middle=center(ring.map(project)),keep=labelPoint([ring.map(project)],34,13)
  return <svg className="board draft" viewBox={`0 0 360 ${bottom+28+below.length*gap}`} role="img" aria-label={`Cutting diagram for plank ${piece.id}`}>
    <defs><pattern id={waste} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="var(--sub)" opacity=".45"/></pattern></defs>
    <rect x={padX} y={top} width={right-padX} height={tall} fill={`url(#${waste})`} stroke="var(--sub)"/>
    <path d={pathOf([[ring]],project)} fill="#785949"/>
    {[['top',above,top,-1],['bottom',below,bottom,1]].map(([side,list,level,way])=>list.map((mark,index)=>{
      const from=project([mark.from==='left'?0:oak.length,0])[0],to=project(mark.point)[0]
      return <Measure key={side+index} start={[Math.min(from,to),level]} end={[Math.max(from,to),level]} offset={way*(10+index*gap)} label={inch(mark.distance)} size={14} datum={from<to?'start':'end'} active/>
    }))}
    {['left','right'].flatMap(side=>marks(side).map((mark,index)=>{
      const x=side==='left'?padX:right,ends=[project([0,mark.from==='bottom'?0:oak.width])[1],project(mark.point)[1]].sort((first,second)=>second-first)
      return <Measure key={side+index} start={[x,ends[0]]} end={[x,ends[1]]} offset={(side==='left'?-1:1)*(9+index*15)} label={inch(mark.distance)} size={13} active/>
    }))}
    {cuts.map((cut,index)=>{
      const [first,second]=cut.marks.map(mark=>project(mark.point))
      // Prefer the end where the piece being kept comes to a sharp point, then any end whose label is clear of the others.
      const rank=([tip,far])=>(ring.some(point=>dist(project(point),tip)<1)?0:2)+((middle[0]-tip[0])*(far[0]-tip[0])>0?0:1)
      const tips=cut.angle>1&&cut.angle<89?[[first,second],[second,first]].filter((_,side)=>['top','bottom'].includes(cut.marks[side].side)||cut.marks[side].corner).sort((one,two)=>rank(one)-rank(two)):[]
      let arc=null
      for(const [tip,far] of tips) {
        const way=Math.sign(far[0]-tip[0]),down=Math.sign(far[1]-tip[1]),turn=cut.angle*Math.PI/180
        const spot=(radius,angle)=>[tip[0]+way*radius*Math.cos(angle),tip[1]+down*radius*Math.sin(angle)]
        const [x,y]=spot(44,turn*.42)
        if(spots.some(other=>Math.abs(other[0]-x)<46&&Math.abs(other[1]-y)<14)) continue
        spots.push([x,y])
        arc=<><path d={`M${spot(20,0)}A20 20 0 0 ${way*down>0?1:0} ${spot(20,turn)}`} fill="none" stroke="#fff" strokeWidth="1.4"/><text className="angle" x={x} y={y}>{degrees(cut.angle)}</text></>
        break
      }
      return <g key={index}><path className="cutLine" d={line(first,second)}/>{arc}{cut.marks.map((mark,side)=><circle key={side} className="cutMark" cx={project(mark.point)[0]} cy={project(mark.point)[1]} r="3.2"/>)}</g>
    })}
    {!cuts.length&&keep&&<text className="angle" x={middle[0]} y={middle[1]}>Full board</text>}
    <text className="origin" x="180" y={bottom+17+below.length*gap}>Door side</text>
  </svg>
}
const spotOf=mark=>mark.corner?`the ${mark.corner} corner`:['top','bottom'].includes(mark.side)?`${inch(mark.distance)} along the ${mark.side} edge`:`${inch(mark.distance)} ${mark.from==='bottom'?'up':'down'} the ${mark.side} end`
export function BoardSteps({piece}) {
  const cuts=boardCuts(piece)
  if(!cuts.length)return <p>No cuts. Use a full board.</p>
  return <><p>Finished side up, door side toward you. Measure along the edges from the <b>{piece.board.end} end</b>.</p>
    <ol className="steps">{cuts.map((cut,index)=>{
      const miter=90-cut.angle
      return <li key={index}><b>{cut.angle<1?'Rip lengthwise':miter<1?'Cut square':`Cut at ${degrees(cut.angle)} to the long edge`}</b>
        <span>Mark {spotOf(cut.marks[0])} and {spotOf(cut.marks[1])}. Join the marks.</span>
        {cut.angle>=1&&miter>=1&&<small>Miter saw: {degrees(miter)}.{miter>50?' Many saws stop near 50°, so use a jigsaw.':''}</small>}</li>
    })}</ol>
    <small>Shaded is offcut. Marks already leave the {inch(oak.gap)} wall gap.</small></>
}


// A whole drywall sheet or ceiling tile, with one piece's cuts measured from the sheet's top left.
export function SheetDiagram({sheet,piece,pick}) {
  const waste=useId(),{width,height}=sheet.box,ring=piece.cut.flat()
  const inside=(axis,limit)=>[...new Map(ring.map(point=>point[axis]).filter(value=>value>.03&&value<limit-.03).map(value=>[inch(value),value])).values()].sort((first,second)=>first-second)
  const across=inside(0,width),down=inside(1,height),gap=27
  const top=16+across.length*gap,left=Math.max(60,16+down.length*gap)
  const scale=Math.min((344-left)/width,330/height),start=left+(344-left-width*scale)/2
  const project=([x,y])=>[start+x*scale,top+y*scale]
  const spot=labelPoint(piece.cut.map(part=>part.map(project)),38,18)??center(piece.cut[0].map(project))
  return <svg className="board draft" viewBox={`0 0 360 ${top+height*scale+12}`} role="img" aria-label={`Cutting diagram for panel ${piece.id}`}>
    <defs><pattern id={waste} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="var(--sub)" opacity=".45"/></pattern></defs>
    <rect x={start} y={top} width={width*scale} height={height*scale} fill={`url(#${waste})`} stroke="var(--sub)"/>
    {sheet.pieces.filter(part=>part.id!==piece.id).map(part=>{
      const [x,y]=center(part.cut[0].map(project)),box=bounds(part.cut[0].map(project))
      return <g key={part.id} className="clickable other" onClick={()=>pick(part)}><path d={pathOf([part.cut],project)} fillRule="evenodd"/>{Math.min(box.width,box.height)>14&&<text transform={`translate(${x} ${y}) rotate(${box.width<30?-90:0})`}>{part.id}</text>}</g>
    })}
    <path d={pathOf([piece.cut],project)} fillRule="evenodd" className="kept"/>
    <g className="guide">{ring.flatMap((point,index)=>{
      const [x,y]=project(point)
      return [point[0]>.03&&point[0]<width-.03&&point[1]>.03?<path key={`x${index}`} d={`M${x} ${top}V${y}`}/>:null,point[1]>.03&&point[1]<height-.03&&point[0]>.03?<path key={`y${index}`} d={`M${start} ${y}H${x}`}/>:null]
    })}</g>
    {across.map((value,index)=><Measure key={value} start={[start,top]} end={[start+value*scale,top]} offset={-9-index*gap} label={inch(value)} size={14} datum="start" active/>)}
    {down.map((value,index)=><Measure key={value} start={[start,top+value*scale]} end={[start,top]} offset={-9-index*gap} label={inch(value)} size={14} datum="end" active/>)}
    {sheetCuts(sheet,piece).map((cut,index)=><path key={index} className="cutLine" d={line(project(cut.start),project(cut.end))}/>)}
    <text className="angle" x={spot[0]} y={spot[1]}>{piece.id}</text>
  </svg>
}
function sheetCuts(sheet,piece) {
  const {width,height}=sheet.box,seen=new Set()
  return piece.cut.flatMap(ring=>ring.map((start,index)=>({start,end:next(ring,index)}))).filter(({start,end})=>{
    if(dist(start,end)<1/16) return false
    const edge=[[0,0],[0,width],[1,0],[1,height]].some(([axis,value])=>Math.abs(start[axis]-value)<.03&&Math.abs(end[axis]-value)<.03)
    const key=[start,end].map(point=>point.map(value=>value.toFixed(2)).join()).sort().join()
    return !edge&&!seen.has(key)&&seen.add(key)
  })
}
export function SheetSteps({sheet,piece,back}) {
  const {width,height}=sheet.box,cuts=sheetCuts(sheet,piece)
  if(!cuts.length)return <p>No cuts. Use the full {sheet.id.startsWith('T')?'tile':'sheet'}.</p>
  const range=(axis,limit,{start,end},word)=>{
    const [low,high]=[start[axis],end[axis]].sort((first,second)=>first-second)
    return low<.03&&high>limit-.03?'':` From ${inch(low)} to ${inch(high)} ${word}.`
  }
  return <><p>{back?'Back side up, because the plan looks down from above.':'Finished side up.'} Measure from the top left corner.</p>
    <ol className="steps">{cuts.map((cut,index)=>{
      const run=Math.abs(cut.end[0]-cut.start[0]),rise=Math.abs(cut.end[1]-cut.start[1])
      const [title,detail]=run<.03?[`Cut down, ${inch(cut.start[0])} from the left`,range(1,height,cut,'down')]:rise<.03?[`Cut across, ${inch(cut.start[1])} from the top`,range(0,width,cut,'from the left')]:
        [`Cut at ${degrees(Math.atan2(run,rise)*180/Math.PI)} to the side edge`,`Mark ${[cut.start,cut.end].map(([x,y])=>`${inch(x)} right, ${inch(y)} down`).join(' and ')}. Join the marks.`]
      return <li key={index}><b>{title}</b>{detail&&<span>{detail}</span>}</li>
    })}</ol></>
}

// One wall's framing seen from inside the room. Numbers mark the left edge of each upright.
export function FramePlan({wall,frame,config,member,pick}) {
  const {width,height}=wall,padX=34,top=30
  const scale=Math.min((360-padX*2)/width,230/height),left=(360-width*scale)/2,floor=top+height*scale
  const box=part=>({x:left+part.left*scale,y:floor-(part.top+part.height)*scale,width:part.width*scale,height:part.height*scale})
  const uprights=[...new Set(frame.members.filter(part=>part.width<part.height&&part.role!=='Cripple').map(part=>part.left))].sort((first,second)=>first-second)
  const xs=uprights.map(position=>left+(position+.75)*scale),spots=[...xs]
  for(let index=1;index<spots.length;index++)spots[index]=Math.max(spots[index],spots[index-1]+13)
  for(let index=spots.length-1,limit=352;index>=0;index--){spots[index]=Math.min(spots[index],limit);limit=spots[index]-13}
  const chosen=frame.members[member],stud=frame.members.find(part=>part.role==='Stud')
  const about=chosen&&`${chosen.role} · ${inch(Math.max(chosen.width,chosen.height))} long`
  const where=chosen&&`${chosen.width>chosen.height?'Starts':'Left edge'} ${inch(chosen.left)} from left · ${inch(chosen.top)} up`
  return <svg className="draft frame" viewBox={`0 0 360 ${floor+98}`} role="img" aria-label={`${wall.name} framing`}>
    <Measure start={[left,top]} end={[left+width*scale,top]} offset={-9} label={inch(width)} size={12}/>
    <Measure start={[left,floor]} end={[left,top]} offset={-9} label={inch(height)} size={12}/>
    {stud&&<Measure start={[left+width*scale,floor-(stud.top+stud.height)*scale]} end={[left+width*scale,floor-stud.top*scale]} offset={-9} label={inch(stud.height)} size={12}/>}
    {frame.members.map((part,index)=><g key={index} className="clickable" role="button" aria-label={`${part.role}, ${inch(Math.max(part.width,part.height))}`} onClick={()=>pick(index===member?null:index)}>
      <rect {...box(part)} fill={index===member?'#4a86f7':part.role==='Header'?'#c98c4e':part.width>part.height?'#d9a566':'#e7b477'} stroke={index===member?'#0f46bd':'#81582c'} strokeWidth=".7"/>
      <rect {...box(part)} fill="none" stroke="transparent" strokeWidth={part.width>part.height?5:11} pointerEvents="all"/>
    </g>)}
    {wall.id==='D'&&<text className="origin" x={left+(frame.door+config.door/2)*scale} y={floor-config.head*scale/2}><tspan x={left+(frame.door+config.door/2)*scale} dy="-8">Door</tspan><tspan x={left+(frame.door+config.door/2)*scale} dy="17">{inch(config.door)}</tspan></text>}
    {uprights.map((position,index)=><g key={position} className="mark"><path d={`M${xs[index]} ${floor+2}V${floor+6}L${spots[index]} ${floor+12}`}/><text transform={`translate(${spots[index]} ${floor+16}) rotate(-90)`}>{inch(position)}</text></g>)}
    <text className="origin" x="180" y={floor+76}>{about??'Left edge of each stud, from the left end'}</text>
    <text className="origin" x="180" y={floor+92}>{where??'Seen from inside · tap a board'}</text>
  </svg>
}

function Stick({group,length,kerf,face}) {
  let from=0
  const scale=358/length
  return <svg className="stick" viewBox="0 0 360 32" role="img" aria-label={`${inch(length)} stick cut to ${group.cuts.map(cut=>inch(cut.length)).join(' and ')}`}>
    <rect x="1" y="2" width="358" height="28" className="spare"/>
    {group.cuts.map((cut,index)=>{
      const x=1+from*scale,wide=cut.length*scale,label=inch(cut.length)
      from+=cut.length+kerf
      return <g key={index} opacity={face&&!group.boards.some(board=>board.cuts[index].face===face)?.45:1}>
        <rect x={x} y="2" width={wide} height="28" fill="#e2ae70"/>
        {wide>label.length*8&&<text x={x+wide/2} y="16.5">{label}</text>}
        {x+wide<358&&<path className="cutLine" d={`M${x+wide} 0V32`}/>}
      </g>
    })}
  </svg>
}
export function Sticks({batch,config,face,role}) {
  return <div className="sticks">{sticks(batch,face,role).map(group=>{
    const {cuts,boards}=group,left=batch.length-cuts.reduce((sum,cut)=>sum+cut.length,0)-config.kerf*cuts.length
    const whole=cuts.length===1&&left<0,walls=[...new Set(boards.map(board=>board.cuts[0].face))]
    return <div key={group.key}>
      <div className="row"><b>{boards.length} × {cuts.map(cut=>inch(cut.length)).join(' + ')}</b><small>{whole?'Full stick, no cut':left>0?`${inch(left)} left`:''}</small></div>
      <Stick {...{group,face}} length={batch.length} kerf={config.kerf}/>
      <small>{cuts.length===1?`${cuts[0].role} · ${walls.map(id=>`${wallName(id)}${walls.length>1?` ${boards.filter(board=>board.cuts[0].face===id).length}`:''}`).join(', ')}`:[...new Set(cuts.map(cut=>`${wallName(cut.face)} ${cut.role.toLowerCase()}`))].join(' + ')}</small>
    </div>
  })}</div>
}
export function WallCuts({data,config,face,role}) {
  const batches=data.wood.stock.filter(batch=>batch.cuts.some(cut=>cut.face===face&&(!role||cut.role===role)))
  const note=(!role||role==='Top plate')&&plateNote(batches,face)
  return <>{batches.map(batch=><React.Fragment key={batch.type+batch.length}><h3 className="stickTitle">{batch.type} · {inch(batch.length)} sticks</h3><Sticks {...{batch,config,face,role}}/></React.Fragment>)}
    {note&&<p className="note">{note}</p>}
    <small>Orange is a cut line. Faded pieces are for another wall.</small></>
}

import React,{useState,useRef,useLayoutEffect} from 'react'
import {Box,Columns3,Focus,Hand,Layers,Minus,Move3d,Plus,RotateCcw,Ruler,ChevronDown,Scan} from 'lucide-react'
import {along,bounds,dist,inch,next,rect,area} from './room.js'
import {Measure,Planks,pathOf,center,labelPoint,line} from './Drawing.jsx'

const rad=Math.PI/180
const home={yaw:22,tilt:33,zoom:1,panX:0,panY:0}
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
const lift=(point,height)=>[point[0],point[1],height]
const wallPoly=(start,end,base,height)=>[lift(start,base),lift(end,base),lift(end,height),lift(start,height)]
const tone=['#e4e9f0','#cdd6e1','#a7b3c4','#8898b0']
const steel=['#59636f','#46505c','#363f4a','#2b333d']
const timber=['#f6d3a3','#e7b477','#cb9359','#9c6239']

export function useBounds() {
  const ref=useRef(null),[size,resize]=useState({width:800,height:600})
  useLayoutEffect(()=>{
    resize(ref.current.getBoundingClientRect())
    const observer=new ResizeObserver(([entry])=>resize(entry.contentRect))
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[])
  return [ref,size]
}
export function useCamera(orbit=true,reset=home) {
  const [camera,set]=useState(reset),[pan,setPan]=useState(false)
  const pointers=useRef(new Map()), moved=useRef(false)
  const zoom=factor=>set(previous=>({...previous,zoom:clamp(previous.zoom*factor,.5,5)}))
  const handlers={
    onPointerDown(event) {
      if(event.isPrimary)pointers.current.clear()
      if(!pointers.current.size) moved.current=false
      else moved.current=true
      if(pointers.current.size>=2)return
      pointers.current.set(event.pointerId,[event.clientX,event.clientY])
    },
    onPointerMove(event) {
      const active=pointers.current, before=active.get(event.pointerId)
      if(!before) return
      const after=[event.clientX,event.clientY]
      if(!moved.current && dist(before,after)<4) return
      moved.current=true
      event.currentTarget.setPointerCapture(event.pointerId)
      active.set(event.pointerId,after)
      const other=Array.from(active.values()).find(point=>point!==after)
      const deltaX=after[0]-before[0],deltaY=after[1]-before[1]
      if(other) {
        const radius=dist(before,other),nextRadius=dist(after,other)
        if(Math.min(radius,nextRadius)<5)return
        const angle=point=>Math.atan2(point[1]-other[1],point[0]-other[0])/rad
        const turn=(angle(after)-angle(before)+540)%360-180
        set(previous=>({...previous,zoom:clamp(previous.zoom*nextRadius/radius,.5,5),
          yaw:previous.yaw+(orbit?turn:0),panX:previous.panX+deltaX/2,panY:previous.panY+deltaY/2}))
      }
      else if(!orbit||pan||event.shiftKey) set(previous=>({...previous,panX:previous.panX+deltaX,panY:previous.panY+deltaY}))
      else set(previous=>({...previous,yaw:previous.yaw+deltaX*.42,tilt:clamp(previous.tilt+deltaY*.32,8,84)}))
    },
    onPointerUp:event=>pointers.current.delete(event.pointerId),
    onPointerCancel:event=>pointers.current.delete(event.pointerId),
    onPointerLeave(event) {
      // iOS also fires this while a touch moves from a panel to this element's capture. The finger is still down.
      if(!event.currentTarget.hasPointerCapture(event.pointerId))pointers.current.delete(event.pointerId)
    },
    onClickCapture(event){if(moved.current && event.detail) event.stopPropagation()},
    onWheel:event=>zoom(Math.exp(-event.deltaY*.002))
  }
  const toolbar=<div className="tools island">
    {orbit&&<><button title="Orbit" aria-pressed={!pan} onClick={()=>setPan(false)}><Move3d/></button><button title="Pan" aria-pressed={pan} onClick={()=>setPan(true)}><Hand/></button><i/></>}
    <button title="Zoom out" onClick={()=>zoom(.82)}><Minus/></button><button className="zoom" title="Fit view" onClick={()=>set(previous=>({...previous,zoom:1,panX:0,panY:0}))}>{Math.round(camera.zoom*100)}%</button><button title="Zoom in" onClick={()=>zoom(1.22)}><Plus/></button><i/>
    <button title="Reset view" onClick={()=>{set(reset);setPan(false)}}>{orbit?<RotateCcw/>:<Scan/>}</button>
  </div>
  return {camera,set,handlers,toolbar}
}

function projection(size,camera,data,config,isolated) {
  const {width,height}=size, {model}=data
  const {yaw,tilt,panX,panY,zoom}=camera
  const sine=Math.sin(yaw*rad),cosine=Math.cos(yaw*rad),pitch=tilt*rad
  const raw=([horiz,vert,up=0])=>[horiz*cosine-vert*sine,(horiz*sine+vert*cosine)*Math.sin(pitch)-up*Math.cos(pitch)]
  const extent=isolated?isolated.shape.flat(2).map(isolated.map):model.points.flatMap(point=>[lift(point,0),lift(point,config.height)])
  const box=bounds(extent.map(raw)),small=width<600
  const padding=small?80:128
  const verticalPad=height<245?86:small?78:119
  const scale=Math.max(.1,Math.min((width-padding)/Math.max(box.width,1),(height-verticalPad)/Math.max(box.height,1)))*zoom
  const project=point=>{
    const [horiz,vert]=raw(point)
    return [width/2+panX+(horiz-box.left-box.width/2)*scale,height/2+panY+(vert-box.top-box.height/2)*scale]
  }
  const depth=([horiz,vert])=>horiz*sine+vert*cosine
  const visible=wall=>(wall.end[0]-wall.start[0])*cosine-(wall.end[1]-wall.start[1])*sine>0
  return {project,depth,scale,visible,small}
}

function Prism({ring,base,top,project,depth,colors=tone,stroke='#7d8ba0',weight=.7}) {
  const edges=ring.map((start,index)=>({start,end:next(ring,index),index})).sort((first,second)=>depth(first.start)+depth(first.end)-depth(second.start)-depth(second.end))
  return <g stroke={stroke} strokeLinejoin="round" strokeWidth={weight}>
    {edges.map(({start,end,index})=><polygon key={index} fill={colors[1+index%3]} points={wallPoly(start,end,base,top).map(project).join(' ')}/>)}
    <polygon fill={colors[0]} points={ring.map(point=>project(lift(point,top))).join(' ')}/>
  </g>
}
function Door({data,config,view,show=true}) {
  const {model}=data, {jamb}=model, wall=model.walls[2]
  const local=(distance,inset)=>{
    const [horiz,vert]=along(wall.start,wall.end,distance)
    return [horiz-(wall.end[1]-wall.start[1])/wall.width*inset,vert+(wall.end[0]-wall.start[0])/wall.width*inset]
  }
  const swing=config.door-2.6, angle=61*rad
  const leaf=(distance,inset=0)=>local(jamb+1.3+distance*Math.cos(angle)-inset*Math.sin(angle),distance*Math.sin(angle)+inset*Math.cos(angle))
  const map=([distance,height])=>view.project(lift(leaf(distance,-.7),height))
  const frame=(from,to,base)=><Prism {...view} base={base} top={config.head} ring={[local(from,-3),local(to,-3),local(to,1),local(from,1)]} colors={['#fdfefe','#e3e8ed','#9daab9','#fafbfd']}/>
  return <g className="door3d">
    <path d={'M'+Array.from({length:28},(_,index)=>view.project(lift(local(jamb+1.3+swing*Math.cos(angle*index/27),swing*Math.sin(angle*index/27)),.4))).join('L')} stroke="#86919f" strokeDasharray="4 3" fill="none"/>
    {show&&<><Prism {...view} ring={[leaf(0,-.7),leaf(swing,-.7),leaf(swing,.7),leaf(0,.7)]} base={.5} top={config.head-1.4} colors={['#ffffff','#e7ebef','#8996a8','#f2f4f6']}/>
    {view.project(leaf(swing))[0]<view.project(leaf(0))[0] && [5,config.head*.45].map((bottom,index)=><path key={index} fill="#e2e7ec" stroke="#b8c2cc" d={pathOf([rect(Math.max(1,swing-7),index?config.head*.47:config.head*.33,3.5,bottom)],map)}/>)}
    <circle cx={map([swing-3,36])[0]} cy={map([swing-3,36])[1]} r={Math.max(1.8,view.scale*1.2)} fill="#546175"/>
    {frame(jamb,jamb+1.3,0)}{frame(jamb+config.door-1.3,jamb+config.door,0)}{frame(jamb,jamb+config.door,config.head-1.5)}</>}
  </g>
}
function Floor({data,view,vinyl,pick,selection,focused=false}) {
  const {points,box}=data.model,{project,scale}=view
  const outline=points.map(project).join(' ')
  const lines=[]
  for(let row=0;!vinyl&&row<box.height;row+=18) {
    const depth=box.top+row
    lines.push(line(project([box.left,depth]),project([box.left+box.width,depth])))
    for(let col=0;col<box.width;col+=36) lines.push(line(project([box.left+col,depth]),project([box.left+col,depth+18])))
  }
  return <g>
    <defs><clipPath id="footprint"><polygon points={outline}/></clipPath></defs>
    <polygon points={outline} transform={`translate(0 ${scale*6})`} filter="url(#shadow)" opacity=".24" fill="#243448"/>
    <Prism {...view} ring={points} base={-4} top={0} colors={['url(#concrete)','#b6bfca','#8996a5','#a2afbc']}/>
    {vinyl&&<g className="clickable" onClick={focused?undefined:()=>pick('V')}>
      <Planks face={data.floor.face} project={project} selected={selection.part} pick={focused?piece=>pick('V',piece.id):undefined}/>
    </g>}
    {!focused&&<g clipPath="url(#footprint)" pointerEvents="none"><path d={lines.join('')} stroke="#86929b" strokeWidth=".55" opacity=".27"/>
      {data.model.walls.filter(view.visible).map(wall=><path key={wall.id} d={line(project(wall.start),project(wall.end))} stroke="#283853" opacity=".22" strokeWidth={scale*11} filter="url(#shadow)"/>)}</g>}
  </g>
}
function Boards({face,view,selection,pick,labels,roof=false,isolated=false}) {
  const map=point=>view.project(face.map(point))
  const active=selection.face===face.id
  const fill=face.plan?'url(#roof)':face.id==='L'||face.id==='R'?'url(#shade)':'url(#lit)'
  return <g>{face.pieces.map(piece=>{
    const chosen=selection.part===piece.id
    const single=active && !selection.part
    const points=piece.poly[0].map(map),span=bounds(points)
    const show=labels && span.width>(view.small?30:45) && span.height>26 && (!face.plan||area([piece.poly])>300)
    const font=view.small?9:11
    const anchor=show&&piece.area<piece.width*piece.height-.00001?labelPoint(piece.poly.map(ring=>ring.map(map)),font*3.3,font*1.84):center(points)
    return <g key={piece.id} className="modelPart" role="button" aria-label={`${face.name}, ${piece.id}`} onClick={()=>pick(face.id,piece.id)}>
      <path d={pathOf([piece.poly],map)} strokeLinejoin="round" fillRule="evenodd" stroke={chosen?'#1549cc':single?'#467bdf':'#8e9cab'} strokeWidth={chosen?2.3:single?1.35:1} fill={chosen?'url(#select)':single?'url(#blueprint)':fill}/>
      {show&&anchor&&<g transform={`translate(${anchor})`} className="tag" pointerEvents="none"><text fontSize={font+1} y=".34em" textAnchor="middle" fill={chosen?'white':active?'#103e9e':'#344457'}>{piece.id}</text></g>}
    </g>
  })}
  {face.access.map((item,index)=><path key={index} d={pathOf([item.shape],map)} className="ghost"/>)}
  </g>
}

function Wall({face,view,data,config,selection,pick,framed,isolated,labels,full}) {
  const {height,width,start,end}=face
  const inside=view.visible(face)||isolated
  const point=(position,offset=0)=>{
    const [horiz,vert]=along(start,end,position)
    return [horiz+(end[1]-start[1])/width*offset,vert-(end[0]-start[0])/width*offset]
  }
  const block=(from,to,base,top,wood=false)=><Prism {...view} ring={[point(from),point(to),point(to,4),point(from,4)]} base={base} top={top} colors={wood?timber:tone} stroke={wood?'#a6753c':'#8090a1'}/>
  const near=!inside&&!full
  const active=selection.face===face.id
  const ranges=face.id==='D'?[[0,data.model.jamb],[data.model.jamb+config.door,width]]:[[0,width]]
  const members=data.wood.frames[face.id].members
  return <g className="clickable" onClick={event=>{if(!event.target.closest('.modelPart'))pick(face.id)}}>
    {near?ranges.map(([from,to],index)=><g key={index}>
      {block(from,to,0,7)}
      <polygon points={wallPoly(point(from),point(to),0,7).map(view.project).join(' ')} fill={active?'#548bfa':'#c6ced8'} stroke="#8490a0"/>
      <path d={line(view.project(point(from)),view.project(point(to)))} stroke="transparent" strokeWidth="21"/>
    </g>):framed?<g>{[...members].sort((first,second)=>view.depth(point(first.left))-view.depth(point(second.left))).map((part,index)=><g key={index}>{block(part.left,part.left+part.width,part.top,part.top+part.height,true)}</g>)}</g>:<>
      {ranges.map(([from,to],index)=><g key={index}>{block(from,to,0,height)}</g>)}
      {face.id==='D'&&height>config.head&&block(data.model.jamb,data.model.jamb+config.door,config.head,height)}
      <Boards {...{face,view,selection,pick,labels,isolated}}/>
    </>}
  </g>
}

export default function Scene({data,config,selection,pick,mode,setMode,showDims,setDims,go}) {
  const [ref,size]=useBounds()
  const [labels,setLabels]=useState(true),[duct,setDuct]=useState(true)
  const {run,model}=data,roof=mode==='Ceiling',framed=mode==='Framing',full=mode==='Enclosed'
  const flooring=mode==='Flooring'
  const focus=flooring?data.floor.face:data.faces.find(face=>face.id===selection.face)??{...data.ceiling,pieces:[]}
  const isolated=mode==='Isolate'&&focus
  const ceiling=data.faces.find(face=>face.id==='C')
  const facing=focus.up?-Math.atan2(focus.end[1]-focus.start[1],focus.end[0]-focus.start[0])/rad:0
  const reset=flooring?{...home,yaw:0,tilt:74}:isolated&&focus.up?{...home,yaw:facing,tilt:12}:roof||isolated?{...home,yaw:0,tilt:69}:
    focus.up&&!full&&Math.cos((home.yaw-facing)*rad)<=0?{...home,yaw:24+facing}:home
  const {camera,set,handlers,toolbar}=useCamera(true,reset)
  const view=projection(size,camera,data,config,flooring?focus:isolated)
  const {project,visible,depth,small}=view
  const walls=data.faces.slice(0,5).sort((first,second)=>depth(first.start)+depth(first.end)-depth(second.start)-depth(second.end))
  const far=walls.filter(visible),near=walls.filter(wall=>!visible(wall))
  const renderWall=face=><Wall key={face.id} {...{face,data,config,view,selection,pick,isolated,labels,framed,full}}/>
  const high=far.flatMap(wall=>[wall.start,wall.end]).sort((first,second)=>project(first)[0]-project(second)[0])[0]
  const measureWalls=isolated?(focus.up?[focus]:[]):walls
  const previous=useRef(mode)
  useLayoutEffect(()=>{
    if(isolated||mode!==previous.current||(focus.up&&!visible(focus)&&!full)) set(reset)
    previous.current=mode
  },[mode,focus.id])
  const chooseMode=value=>{
    if(value==='Flooring')pick('V')
    else if(value==='Ceiling')pick('C')
    else if(flooring||value!=='Isolate' && focus.plan)pick('B')
    setMode(value)
  }
  return <div className="stage">
    <div className="stageHead"><label className="island dropdown"><Box/>{mode}<ChevronDown/><select aria-label="Model view" value={mode} onChange={event=>chooseMode(event.target.value)}>{['Cutaway','Enclosed','Framing','Ceiling','Flooring','Isolate'].map(name=><option key={name}>{name}</option>)}</select></label>
      <div className="island switches"><button aria-pressed={showDims} title="Dimensions" onClick={()=>setDims(!showDims)}><Ruler/></button>{flooring?<button className="link" onClick={()=>go('Drawings','V',selection.part)}>2D plan</button>:<><button title="Panel labels" aria-pressed={labels} onClick={()=>setLabels(!labels)}><Layers/></button><button title="Beam and duct" aria-pressed={duct} onClick={()=>setDuct(!duct)}><Columns3/></button></>}</div>
    </div>
    <div className="viewPort" ref={ref} {...handlers}>
      <svg key={mode} className="scene" width="100%" height="100%" aria-label="Orbiting room cutaway" role="img">
        <defs>
          {Object.entries({concrete:['#c8cdd3','#f3f1eb'],shade:['#bcc8d6','#dce4ec'],lit:['#f9fafc','#d8dfe6'],roof:['#fdfdfd','#dee4ee'],blueprint:['#dfedff','#a0c6ff'],select:['#8bbdff','#4588ef']}).map(([key,pair])=><linearGradient key={key} id={key} x2=".25" y2="1"><stop stopColor={pair[0]}/><stop offset="1" stopColor={pair[1]}/></linearGradient>)}
          <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={small?4:10}/></filter>
        </defs>
        {flooring?<Floor {...{data,view,pick,selection}} vinyl focused/>:!isolated&&<><Floor {...{data,view,pick,selection}} vinyl={!framed}/>{far.map(renderWall)}
          {!roof&&<g onClick={()=>pick('D')} className="clickable"><Door {...{data,config,view}} show={!framed}/></g>}
          {near.map(renderWall)}
          {duct&&!roof&&<g className="above3d" pointerEvents="none">{run.above.filter(item=>item.poly.length).map(item=>({...item,ring:item.poly[0][0].slice(0,-1)})).sort((first,second)=>depth(center(first.ring))-depth(center(second.ring))).map(item=><Prism key={item.id} {...view} ring={item.ring} base={item.bottom} top={item.top} colors={item.id==='duct'?tone:steel} stroke="#4b5768"/>)}</g>}
          {duct&&!roof&&run.measured&&run.footprint.map((poly,index)=><g key={index} pointerEvents="none">
            <path className="ghost" d={pathOf([poly],point=>project(lift(point,run.bottom)))}/>
            {poly[0].slice(1).map((point,pos)=><path key={pos} className="ghost" d={pathOf([[wallPoly(poly[0][pos],point,run.bottom,config.height)]],project)}/>)}</g>)}
          {run.boxed&&!roof&&data.faces.slice(6).map(face=><Boards key={face.id} {...{view,face,selection,pick,labels}}/>)}
          {roof&&(ceiling?<Boards face={ceiling} {...{view,selection,pick,labels}}/>:<path d={pathOf([[model.points]],point=>project(lift(point,config.height)))} stroke="#6483ae" fill="#dce8f5" opacity=".86"/>)}
          {duct&&roof&&<path className="ghost" d={pathOf(run.footprint,point=>project(lift(point,data.level)))}/>}
        </>}
        {isolated&&(model.walls.some(wall=>wall.id===focus.id)?renderWall(focus):focus.pieces.length?<Boards face={focus} {...{view,selection,pick,labels}}/>:<path d={pathOf(focus.shape,point=>project(focus.map(point)))} stroke="#6483ae" fill="#dce8f5"/>)}
        {showDims&&<g pointerEvents="none">{measureWalls.map(wall=>{
          const raised=!flooring&&(visible(wall)||isolated||roof||full),up=raised?(roof?data.level:wall.height+(wall.base??0)):0
          const from=project(lift(wall.start,up)),to=project(lift(wall.end,up))
          if(dist(from,to)<(small?39:65)) return null
          return <Measure key={wall.id} start={from} end={to} offset={small?-15:-24} label={inch(wall.width)} active={selection.face===wall.id} size={small?11:14}/>
        })}
        {high&&!flooring&&!roof&&!isolated&&camera.tilt<58&&<Measure start={project(high)} end={project(lift(high,config.height))} offset={small?-15:-26} label={inch(config.height)} size={small?11:14}/>}
        </g>}
      </svg>
    </div>
    <div className="stageFoot"><div className="compass"><svg viewBox="-25 -25 50 50"><g transform={`rotate(${camera.yaw})`}><path d="M0 -17L7 11L0 6L-7 11Z" fill="var(--blue)"/><path d="M0 -17V6L-7 11Z" fill="var(--ink)"/></g></svg>Back</div>{toolbar}<button title="Isolate selection" className="island isolate" onClick={()=>chooseMode(isolated||flooring?'Cutaway':'Isolate')}><Focus/> {isolated||flooring?'All walls':'Isolate'}</button></div>
    {!flooring&&((roof&&!ceiling)||(duct&&!run.measured))&&<div className="floatingNote">{roof&&!ceiling?'Ceiling not in buy list':'Beam and duct placed from the scan'}</div>}
  </div>
}

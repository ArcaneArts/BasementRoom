import React,{useState,useEffect,useRef,useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Box,PanelsTopLeft,Ruler,ShoppingCart,Share,ArrowRight,ChevronDown,ChevronUp,ChevronRight,ChevronLeft,Sun,Moon,Monitor,Maximize2,X,Download,Printer,Copy,RotateCcw,FileUp,SquareStack,Link,ClipboardPaste} from 'lucide-react'
import {initial,inch,num,square,feet,upgrade} from './room.js'
import {plan} from './surfaces.js'
import {format} from './layout.js'
import {wallName} from './wood.js'
import {money,costTitle} from './materials.js'
import {layoutNote,oak,plankSize} from './floor.js'
import Scene,{useCamera} from './Scene.jsx'
import {Outline,Plan} from './Drawing.jsx'
import {BoardDiagram,BoardSteps,FramePlan,SheetDiagram,SheetSteps,WallCuts} from './Cuts.jsx'
import {Measurements,Areas,Warn} from './Controls.jsx'
import Shopping,{takeoff} from './Shopping.jsx'
import {Report} from './Report.jsx'
import {Edge,tick,useEdges,useNotices,useSwipeClose} from './Chrome.jsx'
import {native,site} from './native.js'
import logo from './mark.svg'

const storage='boardplan.room.v1'
const tabs=[['Model',Box],['Drawings',PanelsTopLeft],['Measurements',Ruler],['Shopping',ShoppingCart]]
const themes={System:Monitor,Light:Sun,Dark:Moon}
const current=config=>({config,data:plan(config)})
function readPlan(text) {
  const saved=upgrade(JSON.parse(text))
  const config=Object.fromEntries(Object.keys(initial).map(key=>[key,saved[key]??initial[key]]))
  if(typeof config.prices==='object'&&!Array.isArray(config.prices)) {
    config.prices=Object.fromEntries(Object.entries(config.prices).filter(([key])=>!key.startsWith('floor:')))
  }
  return current(config)
}
function restore() {
  try {
    const saved=native?window.savedPlan:localStorage.getItem(storage)
    if(saved) return readPlan(saved)
  } catch {return {...current(initial),error:'Could not open your plan. Showing original measurements.'}}
  return current(initial)
}
function saveFile(text,name,type) {
  if(native)return native('file',text,name)
  const url=URL.createObjectURL(new Blob([text],{type}))
  const anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),15000)
}
function SurfacePicker({face,data,change,includeFloor=false}) {
  return <label className="surfacePicker"><h2>{face.name}</h2><ChevronDown/><select aria-label="Choose surface" value={face.id} onChange={event=>change(event.target.value)}>
    {includeFloor&&<option value="P">Floor plan</option>}
    <option value="V">Flooring</option>
    {data.faces.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    {data.groups.length===1&&<option value="C">Ceiling reference</option>}
  </select></label>
}
function Flat({children,reset}) {
  const {camera,handlers,toolbar,set}=useCamera(false)
  useEffect(()=>{set(value=>({...value,zoom:1,panX:0,panY:0}))},[reset])
  return <><div className="viewPort flat" {...handlers}><div style={{transform:`translate(${camera.panX}px,${camera.panY}px) scale(${camera.zoom})`}}><div className="drawing" key={reset}>{children}</div></div></div><div className="stageFoot">{toolbar}</div></>
}
class ModelBoundary extends React.Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return this.props.children
    return <div className="unavailable"><p>3D view unavailable.</p><button className="primary" onClick={()=>this.props.go('Drawings')}>Open drawings</button></div>
  }
}
function Shapes({data,selection,select,setExpanded,face,piece,sheet,stock,toggleStock,viewSheet,mode,setMode,config,member,setMember}) {
  const floor=face.id==='P',vinyl=face.id==='V',frame=!stock&&mode==='Framing'&&data.wood.frames[face.id]
  const leave=()=>{if(mode==='Framing')setMode('Cutaway')}
  return <div className="stage">
    <div className="stageHead"><div className="island"><button aria-pressed={floor} onClick={()=>select('P')}>Plan</button><button aria-pressed={!floor&&!vinyl&&!stock&&!frame} onClick={()=>{leave();if(floor||vinyl)select('B');toggleStock(false)}}>Elevation</button>{floor||vinyl?<button aria-pressed={vinyl} onClick={()=>select('V')}>Floor</button>:<button aria-pressed={stock} disabled={!sheet} onClick={()=>{leave();const first=piece??face.pieces[0];select(first.face,first.id,true)}}>Stock</button>}{!floor&&!vinyl&&data.wood.frames[face.id]&&<button aria-pressed={!!frame} onClick={()=>{select(face.id);setMode('Framing')}}>Framing</button>}</div>
    {stock&&sheet?<label className="island dropdown">{sheet.id}<ChevronDown/><select aria-label="Source sheet" value={sheet.id} onChange={event=>viewSheet(event.target.value)}>{data.sheets.map(item=><option key={item.id} value={item.id}>{item.name} · {item.pieces.map(piece=>piece.id).join(' / ')}</option>)}</select></label>:<label className="island dropdown">{face.name}<ChevronDown/><select aria-label="Drawing surface" value={face.id} onChange={event=>select(event.target.value)}><option value="P">Floor plan</option>{[data.floor.face,...data.walls,data.ceiling,...data.soffit].map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    </div>
    <Flat reset={stock?sheet?.id:face.id+!!frame}>{frame?<FramePlan {...{frame,config,member}} wall={face} pick={setMember}/>:stock&&sheet?<Outline face={sheet} stock selected={piece?.id} pick={part=>select(part.face,part.id,true)}/>:floor?<Plan model={data.model} pick={select}/>:<Outline face={face} selected={selection.part} pick={part=>{select(face.id,part.id);if(vinyl)setExpanded(true)}} ghost={face.id==='C'&&data.run.measured?data.run.footprint:null} above={face.id==='C'?data.run.above:null}/>}</Flat>
    {!frame&&<div className="drawingHint">{stock?'Hatching marks scrap':floor?'Back at top · assumed door swing':vinyl?layoutNote(data.floor):face.plan?'Dashed outline: duct or access':'Inside view · origin at lower left'}</div>}
  </div>
}
function Stats({items}) {
  return <div className="stats">{items.map(([label,value,secondary])=><div key={label}><small>{label}</small><strong>{value}</strong>{secondary&&<small>{secondary}</small>}</div>)}</div>
}
function PlankInfo({data:{floor},go,select,piece,tab}) {
  const {pieces}=floor.face,index=pieces.indexOf(piece)
  return <>
    {piece&&<BoardDiagram piece={piece}/>}{piece&&<BoardSteps piece={piece}/>}
    <div className="row">{piece?<div className="boardNav"><button className="icon soft" title="Previous plank" disabled={!index} onClick={()=>select('V',pieces[index-1].id)}><ChevronLeft/></button><b>Row {piece.row} of {floor.rows}</b><button className="icon soft" title="Next plank" disabled={index===pieces.length-1} onClick={()=>select('V',pieces[index+1].id)}><ChevronRight/></button></div>:<b>Parallel to door wall</b>}<button className="link" onClick={()=>go(tab==='Model'?'Drawings':'Model','V',piece?.id)}>{tab==='Model'?'Drawing':'3D view'}<ArrowRight/></button></div>
    {!piece&&<small>{layoutNote(floor)}</small>}
    {floor.checkCuts&&<Warn>Check the short ends and stagger. Allow {inch(oak.minLength)} per piece and {inch(oak.stagger)} between adjacent joints.</Warn>}
    <details><summary>{plankSize} · {oak.thickness} mm</summary>
      <p>{oak.brand} {oak.name}<br/>{oak.model} · #{oak.item}</p>
      <small>{oak.wear} mil wear layer · {oak.perBox} planks · {oak.boxArea} ft² per box</small>
    </details>
  </>
}
function Inspector(props) {
  const {data,config,go,select,face,piece,sheet,stock,tab,expanded,setExpanded,mode,viewSheet,member,setMember}=props
  const floor=face.id==='P',vinyl=face.id==='V',framing=mode==='Framing'&&!stock&&data.wood.frames[face.id]
  const drawer=useRef(null),start=useRef(0),edges=useEdges(drawer)
  const swipe=useSwipeClose(()=>setExpanded(false))
  useLayoutEffect(()=>{if(drawer.current)drawer.current.scrollTop=0},[face.id,piece?.id,stock,mode,tab])
  const list=stock?sheet?.pieces:face.pieces
  const entry=piece??face.box
  const label=vinyl?(piece?`Plank ${piece.id}`:oak.name):piece?`Panel ${piece.id}`:framing?'Framing':''
  const showGross=!piece&&Math.abs(face.gross-face.net)>.001
  return <aside className={'inspector'+(expanded?' expanded':'')} {...(expanded?swipe:{})}>
    <div className="insScroll" ref={edges} data-sheet-scroll>
      <div className="insHead"><Edge/>
      <button className="handle" aria-label={expanded?'Collapse details':'Expand details'} onClick={()=>setExpanded(!expanded)} onTouchStart={event=>start.current=event.touches[0].clientY} onTouchEnd={event=>{if(!expanded&&event.changedTouches[0].clientY<start.current-20){event.preventDefault();setExpanded(true)}}}><span/></button>
      <div className="insTitle"><div>{label&&<div className="eyebrow">{label}</div>}
      <SurfacePicker face={face} data={data} includeFloor={tab==='Drawings'} change={id=>select(id)}/></div>
      {piece?<button className="icon soft" title="Clear panel" onClick={()=>select(face.id)}><X/></button>:!vinyl&&<button className="icon soft" title="Edit measurements" onClick={()=>go('Measurements',face.id)}><Ruler/></button>}
      <button title={expanded?'Close details':'More details'} className="phone icon" onClick={()=>setExpanded(!expanded)}>{expanded?<ChevronDown/>:<ChevronUp/>}</button></div>
      </div><div className="insBody" key={`${tab}-${face.id}-${mode}-${stock}`}>
      <Stats items={vinyl&&piece?[['Length',`${num(piece.width)}″`],['Width',`${num(piece.height)}″`],['Cut area',square(piece.area)]]:
        [['Width',inch(entry.width),feet(entry.width)],[face.plan||floor?'Depth':'Height',inch(entry.height),feet(entry.height)],[piece?'Cut area':showGross?'Net area':'Area',square(piece?.area??face.net),piece?piece.sheet:showGross?`${square(face.gross)} gross`:null]]}/>
      {vinyl?<PlankInfo {...props}/>:floor?<><h3>Areas</h3><Areas data={data} go={go}/><p>A Back left · B Back right · C Right joint · D Front joint · E Front left. Confirm door swing.</p></>:framing?<><h3>{framing.existing?'Existing framing':'New framing'}</h3><p>{framing.existing?'Example only. No lumber to buy.':`${framing.feet.toFixed(1)} linear ft · ${inch(config.spacing)} on center`}</p>
        {tab==='Model'&&<FramePlan {...{config,member}} frame={framing} wall={face} pick={setMember}/>}
        <div className="row"><button className="link" onClick={()=>go('Shopping','Framing')}>Edit framing</button><button className="link" onClick={()=>go(tab==='Model'?'Drawings':'Model',face.id,null,false,'Framing')}>{tab==='Model'?'Larger drawing':'3D view'}<ArrowRight/></button></div>
        {framing.existing?<details key={face.id}><summary>Framing cuts · {framing.cuts.length}</summary>{framing.cuts.map((part,index)=><div key={index} className="row"><span>{part.role} · {part.type}</span><b>{inch(part.length)}</b></div>)}</details>:<WallCuts {...{data,config}} face={face.id} role={framing.members[member]?.role}/>}</>:<>
      {face.reference&&<Warn>Reference only. <button className="link" onClick={()=>go('Shopping','Ceiling')}>Choose a ceiling</button></Warn>}
      {piece&&<><SheetDiagram {...{sheet,piece}} pick={part=>select(part.face,part.id,stock)}/><SheetSteps {...{sheet,piece}} back={face.plan}/>
        <div className="row"><span>{format(sheet.key)} · {sheet.id}{piece.rotate?' · turn 90° to hang':''}</span><button className="link" onClick={()=>go('Drawings',face.id,piece.id,true)}>Stock view <Maximize2/></button></div></>}
      <div className="row diagramTitle"><h3>{piece?'Where it goes':stock?'Installed layout':'Panel layout'}</h3>
        {piece?<button className="link" onClick={()=>go(tab==='Model'?'Drawings':'Model',face.id,piece.id)}>{tab==='Model'?'Drawing':'3D view'}<ArrowRight/></button>:(sheet||tab==='Model')&&<button className="link" onClick={()=>go('Drawings',face.id,null,!stock&&tab==='Drawings')}>{stock?'Elevation':tab==='Drawings'?'Stock view':'Open drawing'} <Maximize2/></button>}</div>
      <div className="mini"><Outline face={face} small selected={piece?.id} pick={part=>select(part.face,part.id,stock)}/></div>
      {piece&&<small>From {face.up?'lower':'back'} left: {inch(piece.left)} right, {inch(piece.top)} {face.up?'up':'toward the front'}.</small>}
      {face.id==='D'&&<p>Frame {inch(config.door)} × {inch(config.head)} · {inch(config.height-config.head)} to ceiling<br/>Returns: {inch(data.model.jamb)} at right, {inch(data.model.diagonal-config.door-data.model.jamb)} at front.</p>}
      {face.access?.map((item,index)=><p key={index}>{item.label} · {inch(item.width)} × {inch(item.height)} excluded</p>)}
      {list?.length>0&&<details key={stock?sheet.id:face.id} className="pieceList"><summary>{stock?`Cuts on ${sheet.id}`:'Panel list'} · {list.length}</summary><small>{stock?`${square(sheet.box.width*sheet.box.height-sheet.used)} scrap`:face.orientation}</small>
        {list.map(part=><button key={part.id} aria-label={`Inspect ${part.id}`} className={'pieceRow'+(piece?.id===part.id?' selected':'')} onClick={()=>select(part.face,part.id,stock)}><span className="chip">{part.id}</span><b>{inch(part.width)} × {inch(part.height)}</b><small>{stock?wallName(part.face):part.sheet}</small><ChevronRight/></button>)}
      {sheet&&<button className="link stockLink" onClick={()=>go('Drawings',face.id,piece?.id??sheet.pieces.find(item=>item.face===face.id)?.id,true)}><SquareStack/>View source {sheet.id}<ArrowRight/></button>}
      </details>}
      {!face.plan&&<p className="note">{face.unsupported?'Some seams miss supports. Add backing or change sheet size.':face.supports?.length?'Check supports at seams and openings.':'Verify stud positions before cutting.'}</p>}
      {face.plan&&<Warn>{data.run.alerts.join(' ')}</Warn>}
      </>}
    </div>
    {!vinyl&&<div className="insFooter"><Edge bottom/><button className="estimate" onClick={()=>go('Shopping')}><ShoppingCart/><span><strong>{data.buy} drywall sheets</strong><small>{data.budget.lines.some(line=>line.price!=null)?`${costTitle(data.budget)} · ${money(data.budget.total)}`:`${format(config.stock)} · ${data.wood.buy} boards`}</small></span><ArrowRight/></button></div>}
    </div>
  </aside>
}

function App() {
  const [saved,setSaved]=useState(restore),{config,data}=saved
  const [tab,setTab]=useState('Model'),[store,setStore]=useState()
  const [selection,setSelection]=useState({face:'B',part:null}),[stock,toggleStock]=useState(false)
  const [expanded,setExpanded]=useState(false),[mode,setMode]=useState('Cutaway'),[showDims,setDims]=useState(true)
  const [member,setMember]=useState(null)
  const [dialog,show]=useState(null),[incoming,setIncoming]=useState(null)
  const [notify,notices]=useNotices(saved.error)
  const swipe=useSwipeClose(()=>show(null)),edges=useEdges()
  const [offlineReady,setOfflineReady]=useState(false)
  const modal=useRef(null)
  useEffect(()=>{
    async function register() {
      try {
        await navigator.serviceWorker.register('./sw.js')
        await navigator.serviceWorker.ready
        setOfflineReady(!!(await caches.match(new URL('./',location.href))))
      } catch {setOfflineReady(false)}
    }
    if(!native&&location.protocol!=='file:') register()
  },[])
  useEffect(()=>{
    const viewport=window.visualViewport
    function adjustForKeyboard() {
      const hidden=window.innerHeight-viewport.height
      const field=document.activeElement
      const editing=field?.matches('input,textarea')&&hidden>110&&viewport.scale===1
      document.documentElement.toggleAttribute('data-keyboard',editing)
      document.documentElement.style.setProperty('--keyboard',`${Math.max(0,hidden)}px`)
      if(editing) field.scrollIntoView({block:'nearest'})
    }
    viewport?.addEventListener('resize',adjustForKeyboard)
    return ()=>viewport?.removeEventListener('resize',adjustForKeyboard)
  },[])
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=config.theme
    native?.('theme',config.theme)
    const system=matchMedia('(prefers-color-scheme:dark)')
    const sync=()=>{document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.body).backgroundColor}
    sync()
    system.addEventListener('change',sync)
    return ()=>system.removeEventListener('change',sync)
  },[config.theme])
  useLayoutEffect(()=>{
    if(dialog) {
      modal.current.showModal()
      modal.current.querySelector('.modalBody').scrollTop=0
      modal.current.querySelector('h2').focus({preventScroll:true})
    } else modal.current.close()
  },[dialog])
  function importPlan(text) {
    try {
      setIncoming(readPlan(text));show('Import plan')
    } catch(error) {show(null);notify('Invalid plan. '+error.message)}
  }
  function importLink(text) {
    let link=text.trim()
    try {if(link.includes('#plan='))link=decodeURIComponent(link.split('#plan=')[1])}
    catch {return notify('Could not read this plan link.')}
    importPlan(link)
  }
  async function print() {
    show(null)
    if(!native)return void setTimeout(()=>window.print(),130)
    try {await native('pdf')}catch(error){notify('Could not make the PDF. '+error.message)}
  }
  async function shareLink() {
    if(native)return native('share',planLink)
    if(navigator.share){try{await navigator.share({title:'Basement room',url:planLink});return}catch(error){if(error.name==='AbortError')return}}
    copy(planLink)
  }
  useEffect(()=>{
    function readHash(){if(location.hash.startsWith('#plan=')){
      importLink(location.hash)
      history.replaceState(null,'',location.pathname+location.search)
    }}
    readHash();window.addEventListener('hashchange',readHash);return()=>window.removeEventListener('hashchange',readHash)
  },[])
  function saveFields(updates,replace=false) {
    const next=current(replace?updates:{...config,...updates})
    notify(null,'validation')
    try {native?native('save',JSON.stringify(next.config)):localStorage.setItem(storage,JSON.stringify(next.config))}catch{notify('Could not save locally. Export your plan.')}
    setSaved(next)
    if(!Object.keys(updates).every(key=>['theme','spare','woodExtra','pack','checks','prices'].includes(key))) {
      setMember(null);setSelection({face:['P','V','C',...next.data.faces.map(item=>item.id)].includes(selection.face)?selection.face:'B',part:null});toggleStock(false)
    }
  }
  function edit(updates,replace=false) {
    try {saveFields(updates,replace);return true}
    catch(error) {notify(error.message,'validation');return false}
  }
  function select(id,part=null,isStock=false) {
    setSelection({face:id,part});toggleStock(isStock);if(id!==selection.face)setMember(null)
    if(tab==='Model'&&id==='V')setMode('Flooring')
    else if(tab==='Model'&&mode!=='Isolate') {
      if(id==='C')setMode('Ceiling')
      else if(mode==='Ceiling'||mode==='Flooring') setMode('Cutaway')
    }
  }
  function go(destination,id,part=null,isStock=false,view) {
    notify(null,'validation')
    if(destination==='Shopping')setStore(id)
    else if(id) select(id,part??(isStock?data.faces.find(item=>item.id===id)?.pieces[0]?.id:null),isStock)
    if(destination==='Model') {
      toggleStock(false)
      if((id??selection.face)==='P') select('B')
      setMode(view??((id??selection.face)==='V'?'Flooring':(id??selection.face)==='C'?'Ceiling':part?'Isolate':'Cutaway'))
    }
    if(!id && destination==='Drawings')toggleStock(false)
    if(destination==='Drawings'&&(view||part||isStock))setMode(view??'Cutaway')
    setTab(destination);setExpanded(false);show(null)
  }
  const reference={...data.ceiling,reference:true,pieces:[]}
  const face=selection.face==='P'?{id:'P',name:'Floor plan',box:data.model.box,gross:data.model.floor,net:data.model.floor}:selection.face==='V'?data.floor.face:data.faces.find(item=>item.id===selection.face)??reference
  const piece=face.pieces?.find(part=>part.id===selection.part)
  const sheet=data.sheets.find(item=>item.id===(piece??face.pieces?.[0])?.sheet)
  function viewSheet(id){const part=data.sheets.find(item=>item.id===id).pieces[0];select(part.face,part.id,true)}
  async function copy(text) {
    try {await (native?native('copy',text):navigator.clipboard.writeText(text));tick(true);notify('Copied');show(null)}
    catch {setCopyText(text);show('Copy text')}
  }
  const [copyText,setCopyText]=useState('')
  const shared={config,data,selection,go,select,edit,saveFields,copy,stock:stock&&!!sheet,toggleStock,face,piece,sheet,viewSheet,tab,mode,setMode,member,setMember,expanded,setExpanded,showDims,setDims}
  const Theme=themes[config.theme]
  const planLink=(native?site:location.href.split('#')[0])+'#plan='+encodeURIComponent(JSON.stringify(config))
  return <><div className="app">
    <header><Edge/><div className="brand"><img src={logo} alt=""/><b>Boardplan</b></div>
      <nav><Edge bottom/>{tabs.map(([name,Icon])=><button key={name} aria-label={name} title={name} aria-current={tab===name?'page':undefined} onClick={()=>{tick();go(name)}}><Icon/><span>{name}</span></button>)}</nav>
      <div className="actions"><button title={`Theme: ${config.theme}`} aria-label={`Theme: ${config.theme}`} onClick={()=>edit({theme:{System:'Light',Light:'Dark',Dark:'System'}[config.theme]})}><Theme/><span>{config.theme} theme</span></button><button className="export" aria-label="Export" title="Export" onClick={()=>show('Export & share')}><Share/><span>Export</span></button></div>
    </header>
    {['Model','Drawings'].includes(tab)?<div className={'studio'+(expanded?' raised':'')}>
      <section className="canvas dots">{tab==='Model'?<ModelBoundary go={go}><Scene {...shared} pick={(id,part)=>{select(id,part);if(part)setExpanded(true)}}/></ModelBoundary>:<Shapes {...shared}/>}</section>
      {expanded&&<button className="scrim" aria-label="Dismiss inspector" onClick={()=>setExpanded(false)}/>}
      <Inspector {...shared}/>
    </div>:tab==='Measurements'?<Measurements {...shared}/>:<Shopping {...shared} tab={store} setTab={setStore}/>}
    <dialog ref={modal} {...swipe} aria-labelledby="dialogTitle" onCancel={()=>show(null)} onClick={event=>{if(event.target===modal.current)show(null)}}><div className="modalBody" data-sheet-scroll ref={edges}><div className="dialogHead row"><Edge/><h2 tabIndex={-1} id="dialogTitle">{dialog}</h2><button title="Close" onClick={()=>show(null)}><X/></button></div>
      <div className="modalContent cascade" key={dialog}>
      {dialog==='Export & share'?<>
        <button onClick={print}><Printer/>Print or save PDF</button>
        <button onClick={()=>copy(takeoff(data,config))}><Copy/>Copy shopping list</button>
        <button onClick={shareLink}><Link/>Share plan link</button>
        <button onClick={()=>saveFile(JSON.stringify(config,null,2),'basement-plan.json','application/json')}><Download/>Save plan file</button>
        {native&&<button onClick={()=>show('Paste plan link')}><ClipboardPaste/>Paste plan link</button>}
        <label className="file"><FileUp/>Open plan file<input type="file" accept="application/json,.json" onChange={async event=>{const file=event.target.files[0];if(file)importPlan(await file.text());event.target.value=''}}/></label>
        <button className="danger" onClick={()=>show('Reset room?')}><RotateCcw/>Reset room</button>
        <small>{native||offlineReady?'Ready offline.':'Offline access unconfirmed. Save a PDF.'} Edits stay on this device. Plan links include measurements and prices.</small></>:dialog==='Paste plan link'?<textarea className="linkField" aria-label="Plan link" placeholder="Touch and hold to paste" onChange={event=>{if(event.target.value.includes('#plan='))importLink(event.target.value)}}/>:dialog==='Copy text'?<textarea aria-label="Copy text" readOnly onFocus={event=>event.target.select()} value={copyText}/>:<><p>{dialog==='Import plan'?`Replace this device's plan with the ${square(incoming.data.model.floor)} plan for ${incoming.data.buy} sheets?`:'Restore the original measurements and settings? This clears your prices on this device.'}</p><button className="primary" onClick={()=>{if(edit(dialog==='Import plan'?incoming.config:initial,true)){tick(true);go('Model','B')}}}>{dialog==='Import plan'?'Import':'Reset'}</button></>}
      </div></div></dialog>
    {notices}
  </div><Report data={data} config={config}/></>
}
createRoot(document.getElementById('root')).render(<App/>)

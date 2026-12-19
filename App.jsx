import React,{useState,useEffect,useRef,useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Box,PanelsTopLeft,Ruler,ShoppingCart,Share,ArrowRight,ChevronDown,ChevronUp,ChevronRight,Sun,Moon,Monitor,Maximize2,X,Download,Printer,Copy,RotateCcw,FileUp,SquareStack,Link} from 'lucide-react'
import {initial,inch,square,feet} from './room.js'
import {plan} from './surfaces.js'
import {format,precision} from './layout.js'
import {wallName} from './wood.js'
import {floorSummary,layoutNote,money,costTitle} from './materials.js'
import Scene,{useCamera} from './Scene.jsx'
import {Outline,Plan,vertices} from './Drawing.jsx'
import {Measurements,Areas,Warn} from './Controls.jsx'
import Shopping,{takeoff} from './Shopping.jsx'
import {Report} from './Report.jsx'
import logo from './mark.svg'

const storage='boardplan.room.v1'
const tabs=[['Model',Box],['Drawings',PanelsTopLeft],['Measurements',Ruler],['Shopping',ShoppingCart]]
const themes={System:Monitor,Light:Sun,Dark:Moon}
const current=config=>({config,data:plan(config)})
function restore() {
  try {
    const saved=localStorage.getItem(storage)
    if(saved) return current({...initial,...JSON.parse(saved)})
  } catch {return {...current(initial),error:'Could not open the saved plan. Showing original measurements.'}}
  return current(initial)
}
function saveFile(text,name,type) {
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
  return <><div className="viewPort flat" {...handlers}><div style={{transform:`translate(${camera.panX}px,${camera.panY}px) scale(${camera.zoom})`}}>{children}</div></div><div className="stageFoot">{toolbar}</div></>
}
class ModelBoundary extends React.Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return this.props.children
    return <div className="unavailable"><p>The 3D view could not open. Measurements and cuts are still available.</p><button className="primary" onClick={()=>this.props.go('Drawings')}>Open drawings</button></div>
  }
}
function Shapes({data,selection,select,face,piece,sheet,stock,toggleStock,viewSheet}) {
  const floor=face.id==='P',vinyl=face.id==='V'
  return <div className="stage">
    <div className="stageHead"><div className="island"><button aria-pressed={floor} onClick={()=>select('P')}>Plan</button><button aria-pressed={!floor&&!vinyl&&!stock} onClick={()=>{if(floor||vinyl)select('B');toggleStock(false)}}>Elevation</button>{floor||vinyl?<button aria-pressed={vinyl} onClick={()=>select('V')}>Floor</button>:<button aria-pressed={stock} disabled={!sheet} onClick={()=>{const first=piece??face.pieces[0];select(first.face,first.id,true)}}>Stock</button>}</div>
    {stock&&sheet?<label className="island dropdown">{sheet.id}<ChevronDown/><select aria-label="Source sheet" value={sheet.id} onChange={event=>viewSheet(event.target.value)}>{data.sheets.map(item=><option key={item.id} value={item.id}>{item.name} · {item.pieces.map(piece=>piece.id).join(' / ')}</option>)}</select></label>:<label className="island dropdown">{face.name}<ChevronDown/><select aria-label="Drawing surface" value={face.id} onChange={event=>select(event.target.value)}><option value="P">Floor plan</option>{[data.floor.face,...data.walls,data.ceiling,...data.soffit].map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    </div>
    <Flat reset={stock?sheet?.id:face.id}>{stock&&sheet?<Outline face={sheet} stock selected={piece?.id} pick={part=>select(part.face,part.id,true)}/>:floor?<Plan model={data.model} pick={select}/>:<Outline face={face} selected={selection.part} pick={part=>select(face.id,part.id)} ghost={face.id==='C'?data.run.footprint:null}/>}</Flat>
    <div className="drawingHint">{stock?'Hatching = scrap · tap a cut for placement':floor?'Back at top · door swing assumed':vinyl?layoutNote(data.floor):face.plan?'Top view · dashed area marks duct or access':'Inside face · origin at lower left'}</div>
  </div>
}
function Stats({items}) {
  return <div className="stats">{items.map(([label,value,secondary])=><div key={label}><small>{label}</small><strong>{value}</strong>{secondary&&<small>{secondary}</small>}</div>)}</div>
}
function PlankInfo({data,face,go,piece,tab,config}) {
  return <>
    <div className="row"><b>{piece?`Row ${piece.row}`:face.orientation}</b><button className="link" onClick={()=>go(tab==='Model'?'Drawings':'Model','V',piece?.id)}>{tab==='Model'?'Drawing':'3D view'}<ArrowRight/></button></div>
    <small>{layoutNote(data.floor)} · ⅓ stagger</small>
    {piece&&<><p>From back left: {inch(piece.left)} right, {inch(piece.top)} toward the front.</p>
      <details><summary>Plank coordinates</summary><small>Inches from back left, right and forward.</small><p className="mono">{vertices(piece.poly)}</p></details></>}
    <div className="floorResult"><strong>{data.floor.target.toFixed(2)} ft² with {config.floorWaste}% waste</strong>
      <div>{floorSummary(data.floor)}</div>{!config.flooring&&<small>Excluded from buy list</small>}</div>
  </>
}
function Inspector(props) {
  const {data,config,go,select,face,piece,sheet,stock,tab,expanded,setExpanded,mode,viewSheet}=props
  const floor=face.id==='P',vinyl=face.id==='V',framing=mode==='Framing' && tab==='Model'&&data.wood.frames[face.id]
  const drawer=useRef(null),start=useRef(0)
  useLayoutEffect(()=>{if(drawer.current)drawer.current.scrollTop=0},[face.id,piece?.id,stock,mode,tab])
  const list=stock?sheet?.pieces:face.pieces
  const entry=piece??face.box
  return <aside className={'inspector'+(expanded?' expanded':'')}>
    <button className="handle" aria-label={expanded?'Collapse details':'Expand details'} onClick={()=>setExpanded(!expanded)} onTouchStart={event=>start.current=event.touches[0].clientY} onTouchEnd={event=>{const diff=event.changedTouches[0].clientY-start.current;if(Math.abs(diff)>20)setExpanded(diff<0)}}><span/></button>
    <div className="insScroll" ref={drawer}>
      <div className="insTitle"><div><div className="eyebrow">{vinyl?`${piece?`Plank ${piece.id} · `:''}${data.floor.exact?'Plank layout':'Preview only'}`:piece?`Panel ${piece.id}`:stock?'Source stock':framing?'Framing':'Selected surface'}</div>
      <SurfacePicker face={face} data={data} includeFloor={tab==='Drawings'} change={id=>select(id)}/></div>
      {piece?<button className="icon soft" title="Clear panel" onClick={()=>select(face.id)}><X/></button>:vinyl?<button className="icon soft" title="Edit flooring" onClick={()=>go('Shopping','Flooring')}><ShoppingCart/></button>:<button className="icon soft" title="Edit measurements" onClick={()=>go('Measurements',face.id)}><Ruler/></button>}
      <button title={expanded?'Close details':'More details'} className="phone icon" onClick={()=>setExpanded(!expanded)}>{expanded?<ChevronDown/>:<ChevronUp/>}</button></div>
      <Stats items={[["Width",inch(entry.width),feet(entry.width)],[face.plan||floor?'Depth':'Height',inch(entry.height),feet(entry.height)],[piece?'Cut area':'Net area',square(piece?.area??face.net),piece?piece.sheet:`${square(face.gross)} gross`]]}/>
      {vinyl?<PlankInfo {...props}/>:floor?<><h3>Area by plane</h3><Areas data={data} go={go}/><p>A Back left · B Back right · C Right joint · D Front joint · E Front left. The arc is an assumed swing, not a measured handing.</p></>:framing?<><h3>{framing.existing?'Existing framing':'Planned framing'}</h3><p>{framing.existing?'Illustrative only. Not counted in lumber purchases.':`${framing.feet.toFixed(1)} linear feet · ${inch(config.spacing)} on center.`}</p>
        <button className="link" onClick={()=>go('Shopping','Framing')}>Edit lumber assumptions <ArrowRight/></button>
        {!!framing.cuts.length&&<details key={face.id}><summary>Framing cuts · {framing.cuts.length}</summary>{framing.cuts.map((part,index)=><div key={index} className="row"><span>{part.role} · {part.type}</span><b>{inch(part.length)}</b></div>)}</details>}</>:<>
      {face.reference&&<Warn>Reference only. <button className="link" onClick={()=>go('Shopping','Ceiling')}>Choose a ceiling</button></Warn>}
      {piece&&<><div className="row"><b>Installed position</b><button className="link" onClick={()=>go(tab==='Model'?'Drawings':'Model',face.id,piece.id)}>{tab==='Model'?'Drawing':'3D view'}<ArrowRight/></button></div>
        <p>{inch(piece.left)} right, {inch(piece.top)} {face.up?'up from bottom left':'toward front from back left'}. {face.caption}.</p>
        <div className="row">Exact bounds <b>{precision(piece)}</b></div>
        <details><summary>Cut coordinates</summary><small>Inches, x and y on the installed face. {face.up?'Y goes up.':'Y goes toward front.'}</small><p className="mono">{vertices(piece.poly)}</p><small>On stock, from top left, y goes down.</small><p className="mono">{vertices(piece.cut)}</p></details></>}
      <div className="row diagramTitle"><h3>{stock?'Installed layout':piece?sheet.name:'Panel layout'}</h3>
        {(sheet||tab==='Model')&&<button className="link" onClick={()=>go('Drawings',face.id,piece?.id,!stock&&(!!piece||tab==='Drawings'))}>{stock?'Elevation':piece||tab==='Drawings'?'Stock view':'Open drawing'} <Maximize2/></button>}</div>
      <div className="mini"><Outline face={piece&&!stock?sheet:face} stock={!!piece&&!stock} small selected={piece?.id} pick={part=>select(part.face,part.id,stock)}/></div>
      {piece&&<><div className="row"><span>{format(sheet.key)} · {sheet.id}</span><b>{piece.rotate?'Rotate 90°':'As drawn'}</b></div><small>Stock offset: {inch(piece.cutBox.left)} right, {inch(piece.cutBox.top)} down. Hatching is unused material.</small></>}
      {face.id==='D'&&<p>Looking from inside: {inch(data.model.jamb)} right-wall return, {inch(config.door)} × {inch(config.head)} frame, {inch(data.model.diagonal-config.door-data.model.jamb)} front return. Frame top to main ceiling: {inch(config.height-config.head)}.</p>}
      {face.access?.map((item,index)=><p key={index}>{item.label} · {inch(item.width)} × {inch(item.height)} excluded</p>)}
      {list?.length>0&&<details key={stock?sheet.id:face.id} className="pieceList"><summary>{stock?`Cuts on ${sheet.id}`:'Panel list'} · {list.length}</summary><small>{stock?`${square(sheet.box.width*sheet.box.height-sheet.used)} scrap`:face.orientation}</small>
        {list.map(part=><button key={part.id} aria-label={`Inspect ${part.id}`} className={'pieceRow'+(piece?.id===part.id?' selected':'')} onClick={()=>select(part.face,part.id,stock)}><span className="chip">{part.id}</span><b>{inch(part.width)} × {inch(part.height)}</b><small>{stock?wallName(part.face):part.sheet}</small><ChevronRight/></button>)}
      {sheet&&<button className="link stockLink" onClick={()=>go('Drawings',face.id,piece?.id??sheet.pieces.find(item=>item.face===face.id)?.id,true)}><SquareStack/>View source {sheet.id}<ArrowRight/></button>}
      </details>}
      {!face.plan&&<p className="note">{face.unsupported?'Some seams miss the entered supports. Add backing or change stock.':face.supports?.length?'Check seam supports and opening edges on site.':'Stud positions unverified. Confirm supports before cutting.'}</p>}
      {face.plan&&<Warn>{data.run.alerts.join(' ')}</Warn>}
      </>}
    </div>
    <button className="estimate" onClick={()=>go('Shopping',vinyl?'Flooring':undefined)}><span className="basket"><ShoppingCart/></span><span><strong>{vinyl?'Flooring & prices':`${data.buy} drywall sheets`}</strong><small>{data.budget.lines.some(line=>line.price!=null)?`${costTitle(data.budget)} · ${money(data.budget.total)}`:vinyl?floorSummary(data.floor):`${format(config.stock)} · ${data.wood.buy} lumber sticks`}</small></span><ArrowRight/></button>
  </aside>
}

function App() {
  const [saved,setSaved]=useState(restore),{config,data}=saved
  const [tab,setTab]=useState('Model'),[store,setStore]=useState()
  const [selection,setSelection]=useState({face:'B',part:null}),[stock,toggleStock]=useState(false)
  const [expanded,setExpanded]=useState(false),[mode,setMode]=useState('Cutaway'),[showDims,setDims]=useState(true)
  const [dialog,show]=useState(null),[notice,notify]=useState(saved.error??''),[incoming,setIncoming]=useState(null)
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
    if(location.protocol!=='file:') register()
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
  useEffect(()=>{document.documentElement.dataset.theme=config.theme},[config.theme])
  useEffect(()=>{if(notice){const timer=setTimeout(()=>notify(''),5000);return()=>clearTimeout(timer)}},[notice])
  useEffect(()=>{if(dialog)modal.current?.showModal();else modal.current?.close()},[dialog])
  function importPlan(text) {
    try {
      const next=JSON.parse(text)
      const safe=Object.fromEntries(Object.keys(initial).map(key=>[key,next[key]??initial[key]]))
      setIncoming(current(safe));show('Import plan')
    } catch(error) {notify('Invalid plan. '+error.message)}
  }
  useEffect(()=>{
    function readHash(){if(location.hash.startsWith('#plan=')){
      try {importPlan(decodeURIComponent(location.hash.slice(6)))} catch {notify('Could not read this plan link.')}
      history.replaceState(null,'',location.pathname+location.search)
    }}
    readHash();window.addEventListener('hashchange',readHash);return()=>window.removeEventListener('hashchange',readHash)
  },[])
  function edit(updates,replace=false) {
    try {
      const next=current(replace?updates:{...config,...updates})
      notify('')
      try {localStorage.setItem(storage,JSON.stringify(next.config))}catch{notify('Browser storage unavailable. Export this plan before leaving.')}
      setSaved(next)
      if(!Object.keys(updates).every(key=>['theme','spare','woodExtra','pack','checks','prices','floorUnit','boxArea','owned','planksPerBox','floorWaste','flooring'].includes(key))) {
        setSelection({face:['P','V','C',...next.data.faces.map(item=>item.id)].includes(selection.face)?selection.face:'B',part:null});toggleStock(false)
      }
      return ''
    } catch(error) {notify(error.message);return error.message}
  }
  function select(id,part=null,isStock=false) {
    setSelection({face:id,part});toggleStock(isStock)
    if(tab==='Model'&&id==='V')setMode('Flooring')
    else if(tab==='Model'&&mode!=='Isolate') {
      if(id==='C')setMode('Ceiling')
      else if(mode==='Ceiling'||mode==='Flooring') setMode('Cutaway')
    }
  }
  function go(destination,id,part=null,isStock=false,view) {
    if(destination==='Shopping')setStore(id)
    else if(id) select(id,part??(isStock?data.faces.find(item=>item.id===id)?.pieces[0]?.id:null),isStock)
    if(destination==='Model') {
      toggleStock(false)
      if((id??selection.face)==='P') select('B')
      setMode(view??((id??selection.face)==='V'?'Flooring':(id??selection.face)==='C'?'Ceiling':part?'Isolate':'Cutaway'))
    }
    if(!id && destination==='Drawings')toggleStock(false)
    setTab(destination);setExpanded(false);show(null)
  }
  const reference={...data.ceiling,reference:true,pieces:[]}
  const face=selection.face==='P'?{id:'P',name:'Floor plan',box:data.model.box,gross:data.model.floor,net:data.model.floor}:selection.face==='V'?data.floor.face:data.faces.find(item=>item.id===selection.face)??reference
  const piece=face.pieces?.find(part=>part.id===selection.part)
  const sheet=data.sheets.find(item=>item.id===(piece??face.pieces?.[0])?.sheet)
  function viewSheet(id){const part=data.sheets.find(item=>item.id===id).pieces[0];select(part.face,part.id,true)}
  async function copy(text) {
    try {await navigator.clipboard.writeText(text);notify('Copied to clipboard');show(null)}
    catch {setCopyText(text);show('Copy text')}
  }
  const [copyText,setCopyText]=useState('')
  const shared={config,data,selection,go,select,edit,copy,stock:stock&&!!sheet,toggleStock,face,piece,sheet,viewSheet,tab,mode,setMode,expanded,setExpanded,showDims,setDims}
  const Theme=themes[config.theme]
  const planLink=location.href.split('#')[0]+'#plan='+encodeURIComponent(JSON.stringify(config))
  return <><div className="app">
    <header><div className="brand"><img src={logo} alt=""/><b>Boardplan</b><i/><span>Basement</span></div>
      <nav>{tabs.map(([name,Icon])=><button key={name} aria-current={tab===name?'page':undefined} onClick={()=>go(name)}><Icon/>{name}</button>)}</nav>
      <div className="actions"><button title={`Theme: ${config.theme}`} onClick={()=>edit({theme:{System:'Light',Light:'Dark',Dark:'System'}[config.theme]})}><Theme/></button><button className="primary" onClick={()=>show('Export & share')}><Share/>Export</button></div>
    </header>
    {['Model','Drawings'].includes(tab)?<div className={'studio'+(expanded?' raised':'')}>
      <section className="canvas dots">{tab==='Model'?<ModelBoundary go={go}><Scene {...shared} pick={(id,part)=>{select(id,part);if(part)setExpanded(true)}}/></ModelBoundary>:<Shapes {...shared}/>}</section>
      {expanded&&<button className="scrim" aria-label="Dismiss inspector" onClick={()=>setExpanded(false)}/>}
      <Inspector {...shared}/>
    </div>:tab==='Measurements'?<Measurements {...shared}/>:<Shopping {...shared} tab={store} setTab={setStore}/>}
    <dialog ref={modal} onCancel={()=>show(null)} onClick={event=>{if(event.target===modal.current)show(null)}}><div className="modalBody"><div className="row"><h2>{dialog}</h2><button title="Close" onClick={()=>show(null)}><X/></button></div>
      {dialog==='Export & share'?<><p>Edits stay on this device. Transfer a copy to your phone, or save the drawings before your trip.</p>
        <small>{offlineReady?'App cached for offline use. Try reopening in airplane mode before leaving.':'Offline cache not confirmed. Save a PDF before leaving.'}</small>
        <button onClick={()=>{show(null);setTimeout(()=>window.print(),130)}}><Printer/>Print drawings & buy list / Save PDF</button>
        <button onClick={()=>copy(takeoff(data,config))}><Copy/>Copy shopping list</button>
        <button onClick={async()=>{if(navigator.share){try{await navigator.share({title:'Basement room',url:planLink});return}catch(error){if(error.name==='AbortError')return}}copy(planLink)}}><Link/>Share plan link</button>
        <button onClick={()=>saveFile(JSON.stringify(config,null,2),'basement-plan.json','application/json')}><Download/>Save plan file</button>
        <label className="file"><FileUp/>Open plan file<input type="file" accept="application/json,.json" onChange={async event=>{const file=event.target.files[0];if(file)importPlan(await file.text());event.target.value=''}}/></label>
        <button className="danger" onClick={()=>show('Reset room?')}><RotateCcw/>Reset to original measurements</button>
        <small>Anyone with your plan link can see measurements, inventory and prices. Saved changes never update the public defaults.</small></>:dialog==='Copy text'?<textarea aria-label="Copy text" readOnly onFocus={event=>event.target.select()} value={copyText}/>:<><p>{dialog==='Import plan'?`Open the ${square(incoming.data.model.floor)} plan with ${incoming.data.buy} sheets?`:'Restore all original measurements, inventory, prices and settings?'} This replaces the plan on this device.</p><button className="primary" onClick={()=>{edit(dialog==='Import plan'?incoming.config:initial,true);go('Model','B')}}>{dialog==='Import plan'?'Import':'Reset'}</button></>}
    </div></dialog>
    {notice&&<div className="toast" role="status" onClick={()=>notify('')}>{notice}</div>}
  </div><Report data={data} config={config}/></>
}
createRoot(document.getElementById('root')).render(<App/>)

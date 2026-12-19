import React,{useState,useEffect} from 'react'
import {ChevronDown,TriangleAlert,ArrowRight,X,Plus} from 'lucide-react'
import {initial,readInches,inch,num,square,feet,codes} from './room.js'
import {Plan,Outline} from './Drawing.jsx'
import {wallName} from './wood.js'

export function Select({label,value,options,onChange,disabled=false}) {
  return <label className="control"><span>{label}</span><span className="select"><select disabled={disabled} value={value} onChange={event=>onChange(event.target.value)}>{options.map(item=>Array.isArray(item)?<option value={item[0]} key={item[0]}>{item[1]}</option>:<option key={item}>{item}</option>)}</select><ChevronDown/></span></label>
}
export function Field({label,value,unit='in',onSave,optional=false,original,focus,link,text=false,hint,inputMode,placeholder}) {
  const plain=value==null?'':String(value)
  const [draft,setDraft]=useState(plain),[error,fail]=useState('')
  useEffect(()=>{setDraft(plain);fail('')},[plain])
  function save() {
    if(draft===plain) {fail('');return}
    try {
      const raw=unit==='$'?draft.trim().replace(/^\$\s*/,''):draft.trim()
      if((draft.trim()||!optional)&&inputMode&&!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error('Enter a nonnegative number.')
      const result=onSave(text?draft:!draft.trim() && optional?null:readInches(raw))
      if(result) throw Error(result)
      fail('')
    } catch(error) {fail(error.message)}
  }
  return <div className="field"><div className="control"><div>
    {link?<button className="textLink" onClick={link}>{label}<ArrowRight/></button>:<label>{label}</label>}
    <small>{hint??(unit==='in'&&value!=null?`${inch(value)} · ${feet(value)}`:null)}{original!==undefined&&` · tape ${original}`}</small></div>
    <label className={'entry'+(text?' textEntry':'')}>{unit==='$'&&'$'}<input aria-label={label} value={draft} inputMode={inputMode} placeholder={placeholder??(optional?'Needed':'')} autoComplete="off" enterKeyHint="done" onFocus={event=>{event.target.select();focus?.()}} onChange={event=>setDraft(event.target.value)} onBlur={save} onKeyDown={event=>{if(event.key==='Enter') event.target.blur();if(event.key==='Escape'){setDraft(plain);fail('')}}}/>{unit!=='$'&&unit}</label>
  </div>{error&&<small role="alert">Not applied. {error} <button className="link" onClick={()=>{setDraft(plain);fail('')}}>Undo</button></small>}</div>
}
export function Toggle({children,checked,onChange}) {
  return <label className="control toggle"><span>{children}</span><input type="checkbox" checked={checked} onChange={event=>onChange(event.target.checked)}/></label>
}
export function Segments({value,options,change}) {
  return <div className="segments">{options.map(option=>{
    const [id,label]=Array.isArray(option)?option:[option,option]
    return <button key={id} aria-pressed={value===id} onClick={()=>change(id)}>{label}</button>
  })}</div>
}
export function Warn({children}) {return <div className="warn"><TriangleAlert/>{children}</div>}
export function Access({config,edit,data}) {
  const [face,setFace]=useState('B'),[error,fail]=useState('')
  function add(event) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    try {
      const item={face,label:form.get('label').trim()||'Access'}
      for(const key of ['left','top','width','height']) item[key]=readInches(form.get(key))
      const message=edit({access:[...config.access,item]})
      if(message) throw Error(message)
      event.target.reset();fail('')
    } catch(error) {fail(error.message)}
  }
  const planFace=['C','U'].includes(face)
  return <><p>Reserve rectangles for equipment, access doors and vents. Opening area is removed, but cutouts are not reused. Confirm electrical working space separately.</p>
    {config.access.map((item,index)=><div className="row" key={index}><span>{item.label} · {item.face}<small>{inch(item.width)} × {inch(item.height)} at {inch(item.left)}, {inch(item.top)}{item.face==='U'&&!data.run.boxed?' · inactive':''}</small></span><button title="Remove opening" onClick={()=>edit({access:config.access.filter((item,pos)=>index!==pos)})}><X/></button></div>)}
    <Select label="Opening surface" value={face} options={[...data.walls,data.ceiling,...data.soffit.slice(0,1)].map(item=>[item.id,item.name])} onChange={setFace}/>
    <form onSubmit={add} className="insert"><input placeholder="Opening name" name="label" aria-label="Opening name" maxLength="60"/>
    <div className="pair">{['left','top','width','height'].map((key,index)=><input key={key} name={key} required aria-label={key} placeholder={['From left',planFace?'From back':'From floor','Width','Height'][index]+' (in)'}/>)}</div>
    <small>{planFace?'Use plan coordinates from back left.':'Use the lower left of the interior elevation.'}</small>
    <button className="soft"><Plus/>Add opening</button>{error&&<small role="alert">{error}</small>}</form></>
}
export function DuctFields({config,edit,focus}) {
  return <><p>Enter the outside box footprint. Start at one corner relative to back left. Length runs along the angle, width extends clockwise. At 0° length goes right and width goes toward the front.</p>
    {[['beam','Beam underside'],['drop','Drop from beam'],['underside','Duct underside'],['buildUp','Finish below duct'],['runX','Start from left'],['runY','Start from back'],['angle','Run angle'],['runLength','Run length'],['runWidth','Box width']].map(([key,label])=><Field key={key} label={label} unit={key==='angle'?'°':'in'} optional={initial[key]===null} value={config[key]} focus={focus} onSave={value=>edit({[key]:value})} original={['drop','underside'].includes(key)?'≈'+inch(initial[key]):undefined}/>)}
    <small>95″ minus 11½″ is 83½″ only if the beam and ceiling align. The tape puts the duct at about 82½″. Check both.</small></>
}

export function Measurements({config,edit,data,go,selection,select}) {
  const [check,setCheck]=useState(null),[duct,setDuct]=useState(false)
  const {model}=data
  const focus=id=>{setCheck(null);select(id);setDuct(false)}
  function jump(target) {
    const section=document.getElementById(target)
    if(section.tagName==='DETAILS') section.open=true
    if(target==='duct') setDuct(true)
    else if(target==='entry') focus('D')
    else setDuct(false)
    section.scrollIntoView({block:'start'})
  }
  const field=(key,label,id,extra={})=><Field key={key} label={label} value={config[key]} onSave={value=>edit({[key]:value})} original={inch(initial[key])} focus={()=>focus(id)} link={()=>go('Drawings',id)} {...extra}/>
  const delta=check!=null?model.checks[check]:null
  return <div className="scroll"><main className="workspace measured">
    <div className="sticky"><h1>Measurements</h1><div className="paperView dots">
      {duct?<Outline face={data.faces.find(face=>face.id==='C')??{...data.ceiling,pieces:[{id:'C',poly:[model.points],...model.box}]}} ghost={data.run.footprint}/>:<Plan compact model={model} check={check} focus={selection.face} pick={focus}/>}
    </div>
    <div className="row"><strong>{duct?'Duct footprint':delta?delta.label:'Room perimeter'}</strong><b>{duct?(data.run.measured?'Measured':'Provisional'):inch(delta?.actual??model.perimeter)}</b></div>
    {delta&&<small>Tape {inch(delta.observed)} · calculated {delta.actual.toFixed(2)}″ · difference {(delta.actual-delta.observed).toFixed(2)}″</small>}
    <small className="desktop">A · Back left　 B · Back right　 C · Right joint<br/>D · Front joint　 E · Front left　 Arc shows assumed door swing.</small>
    </div>
    <section className="formPage"><div className="row fieldLinks"><button className="link" onClick={()=>jump('areas')}>Areas by plane <ArrowRight/></button><button className="link" onClick={()=>jump('verify')}>What to remeasure <ArrowRight/></button></div>
      <p>Use inches, like 82.5 or 82 1/2. Edits save here. Tap a wall name to open its drawing.</p>
      <h2>Room envelope</h2>
      {field('back','Back wall','B')}{field('left','Left wall','L')}{field('right','Right wall','R')}{field('front','Front wall','F')}{field('height','Ceiling height','B',{original:'≈95″'})}
      <details><summary>Corner assumptions</summary><p>The three square corners are assumed. Adjust inside angles in degrees if measured.</p>{['leftAngle','rightAngle','frontAngle'].map((key,index)=>field(key,['Back left','Back right','Front left'][index],'P',{unit:'°',link:null,original:undefined}))}</details>
      <h2 id="entry">Angled entry</h2><div className="row">Calculated wall <b>{inch(model.diagonal)}</b></div>
      <small>Original diagonal ≈51″. Frame and returns total 50½″. Calculated from the four straight walls, without stretching them.</small>
      {field('door','Outside frame width','D',{original:'≈35″'})}{field('head','Frame height','D',{original:'≈82½″'})}
      <Select label="Hold offset from" value={config.anchor} options={[["front","Front joint"],["right","Right joint"]]} onChange={anchor=>edit({anchor,offset:config.checks[anchor==='front'?1:2]})}/>
      {field('offset','Fixed return','D',{original:config.anchor==='front'?'≈6″':'≈9½″'})}
      <div className="row">Other return <b>{inch(model.diagonal-config.door-config.offset)}</b></div>
      <h2>Tape checks</h2><p>Select a distance to see its endpoints. These readings do not force the corners to move. The 179″ door reading has no confirmed endpoint.</p>
      {model.checks.map((item,index)=><Field key={index} label={item.label} value={item.observed} hint={`Model ${item.actual.toFixed(2)}″ · Δ ${(item.actual-item.observed).toFixed(2)}″`} original={(index===6?'':'≈')+inch(initial.checks[index])} link={()=>{setDuct(false);setCheck(index)}} focus={()=>{setDuct(false);setCheck(index)}} onSave={value=>edit({checks:config.checks.map((old,pos)=>pos===index?value:old)})}/>)}
      <h2 id="verify">What to remeasure</h2>
      {[
        ['entry','Door wall','Corner to corner, both returns, rough opening and clearance above the trim.'],
        ['duct','Beam & duct','Start and end from back left, direction, outside width, underside heights and finish thickness.'],
        ['centers','Framing','Which walls already have framing, plus stud centers, joists and backing at seams.'],
        ['equipment','Equipment & vents','Mark access panels and vent edges from the drawing origin. Check service clearances.']
      ].map(([target,label,help])=><button key={target} className="checkRow" onClick={()=>jump(target)}><span>{label}<small>{help}</small></span><ArrowRight/></button>)}
      <details id="duct" onToggle={event=>setDuct(event.currentTarget.open)}><summary>Beam & duct</summary><DuctFields config={config} edit={edit} focus={()=>setDuct(true)}/></details>
      <details id="equipment"><summary>Equipment & vent openings</summary><Access {...{config,edit,data}}/></details>
      <details id="centers"><summary>Measured stud centers</summary><p>Inches from the left of each interior elevation, separated by commas. These override assumed board seam supports, not the new lumber estimate.</p>{codes.map(id=><Field key={id} text label={wallName(id)+' supports'} value={config.supports[id]?.join(', ')??''} optional unit="" focus={()=>focus(id)} onSave={text=>edit({supports:{...config.supports,[id]:text.trim()?text.split(',').map(readInches):[]}})}/>)}</details>
      <h2 id="areas">Area by plane</h2><Areas data={data} go={go}/>
    </section>
  </main></div>
}
export function Areas({data,go}) {
  const list=[...data.walls,data.ceiling,...data.soffit,data.floor.face]
  return <div className="areaList"><div><small>Surface</small><small>Gross</small><small>Net</small></div>{list.map(face=><div key={face.id}><button className="textLink" onClick={()=>go('Drawings',face.id)}>{face.name}</button><span>{square(face.gross)}</span><span>{square(face.net)}</span></div>)}<small>Net excludes openings and hidden faces. Ceiling is {data.groups.length>1?'included':'not in this order'}.</small></div>
}

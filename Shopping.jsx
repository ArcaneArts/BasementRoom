import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ArrowRight,ArrowUp,ChevronRight,Clipboard,Plus} from 'lucide-react'
import {codes,feet,inch,square,readInches} from './room.js'
import {available,formats,format,dims,group,describe} from './layout.js'
import {estimate} from './surfaces.js'
import {wallName,woodLabel} from './wood.js'
import {Sticks} from './Cuts.jsx'
import {Areas,Field,Select,Segments,Toggle,Warn,DuctFields} from './Controls.jsx'
import {Edge,useEdges} from './Chrome.jsx'
import {costSummary,costTitle,money,priceLine} from './materials.js'

export function takeoff(data,config) {
  return ['Basement room',`${square(data.model.floor)} floor · ${inch(config.height)} high`,
    ...data.groups.map(batch=>`${groupTitle(batch)}: ${describe(batch)}`),`Wall framing: ${data.wood.feet.toFixed(1)} linear feet`,...data.wood.stock.map(woodLabel),`Already framed: ${config.existing.map(wallName).join(', ')||'None'}`,
    ...data.budget.lines.map(priceLine),costSummary(data.budget),
    'Verify supports, door, duct, electrical and vent access before buying.',...data.run.alerts,...data.wood.warnings].join('\n')
}
export const groupTitle=batch=>({S:'Wall drywall',C:'Ceiling drywall',T:'Ceiling tiles',J:'Soffit drywall'})[batch.prefix]
function Buy({data,config,go,copy,setTab}) {
  const {budget}=data
  const priced=budget.lines.some(line=>line.price!=null)
  return <div className="buy cascade"><div className="row"><h1>Buy list</h1><button className="link" onClick={()=>copy(takeoff(data,config))}><Clipboard/>Copy</button></div>
    <button className="budgetLink" onClick={()=>setTab('Prices')}><span>{priced?`${costTitle(budget)} · ${money(budget.total)}`:`${data.buy} drywall sheets · ${data.wood.buy} boards`}{priced&&<small>Before tax{budget.missing?` · ${budget.missing} incomplete`:''}</small>}</span><span>{priced?'Edit':'Add'} prices <ChevronRight/></span></button>
    {data.groups.map(batch=><button className="buyRow" key={batch.prefix} onClick={()=>go('Drawings',batch.faces[0].id,null,true)}><strong>{batch.buy}</strong><span>{groupTitle(batch)}<small>{format(batch.key)} · {batch.count} used + {batch.extra} spare{batch.packSize>1?` · ${batch.buy/batch.packSize} packs`:''}</small></span><ChevronRight/></button>)}
    {data.wood.stock.map(batch=><button className="buyRow" key={woodLabel(batch)} onClick={()=>setTab('Framing')}><strong>{batch.buy}</strong><span>{batch.type} · {feet(batch.length)}<small>{batch.boards.length} used + {batch.extra} spare</small></span><ChevronRight/></button>)}
    {priced&&<small>{data.buy} drywall sheets · {data.wood.buy} boards</small>}
    <Warn><div><b>{data.run.measured?'Before buying':'Door clearance'}</b><br/>{data.run.alerts.at(-1)}
      <details><summary>All checks</summary>{data.run.alerts.slice(0,-1).join(' ')} {data.wood.warnings.join(' ')} Check framing, access panels and vents. <button className="link" onClick={()=>go('Measurements','D')}>Review measurements</button></details></div></Warn>
  </div>
}
function Batch({batch,go}) {
  return <div className="batch"><div className="row"><b>{groupTitle(batch)}</b><button className="link" onClick={()=>go('Drawings',batch.faces[0].id,null,true)}>See cuts <ArrowRight/></button></div>
    <div className="row">Net area <b>{square(batch.coverage)}</b></div><div className="row">Minimum by area <b>{batch.minimum}</b></div>
    <div className="row">Layout · {batch.parts} pieces <b>{batch.count} {batch.tile?'tiles':'sheets'}</b></div>
    <div className="row">Offcuts before spares <b>{square(batch.scrap)}</b></div>
    <div className="row">Purchased area <b>{square(batch.purchased)}</b></div>
    <small>Minimum: {square(batch.coverage)} ÷ {square(batch.unit)}, rounded up.<br/>{batch.count} used + {batch.extra} spare{batch.packSize>1?`, rounded to packs of ${batch.packSize}`:''} = {batch.buy} to buy.</small></div>
}
function Drywall({data,config,edit,saveFields,go}) {
  const [error,fail]=useState('')
  const estimates=useMemo(()=>available(config).map(key=>key===config.stock?data:estimate(data,config,key)),[data,config])
  function custom(event) {
    event.preventDefault()
    try {
      const key=new FormData(event.target).getAll('size').map(readInches).sort((first,second)=>first-second).join('x')
      saveFields({custom:[...config.custom,key],stock:key})
      fail('');event.target.reset()
    }catch(error){fail(error.message)}
  }
  return <><h2>Sheet size</h2>
    <div className="compare"><div><small>Sheet</small><small>Used</small><small>Pieces</small><small>Offcuts</small><small>Buy</small></div>
      {estimates.map(result=><button key={result.key} onClick={()=>edit({stock:result.key})} aria-pressed={result.key===config.stock} aria-label={`Choose ${result.key}`}><b>{format(result.key)}</b><span>{result.count}</span><span>{result.parts}</span><span>{(result.scrap/144).toFixed(1)} ft²</span><strong>{result.buy}</strong></button>)}
    </div><small>Buy includes spares. Offcuts exclude them.</small>
    <div className="row"><span>{format(config.stock)} drywall</span><b>{data.count} used + {data.buy-data.count} spare</b></div>
    <small>{square(data.coverage)} net · {square(data.purchased)} purchased</small>
    <details><summary>Available sizes & custom stock</summary>
      <p><a href="https://www.americangypsum.com/products/lightroc-lightweight-gypsum-board" target="_blank" rel="noreferrer">American Gypsum</a> lists 54″ sheets in 12′ and 14′ lengths. <a href="https://www.usg.com/content/dam/USG/pdpmovedocuments/sheetrock-ultralight-panels-submittal-en-wb2501.pdf" target="_blank" rel="noreferrer">USG</a> lists lengths from 8′ to 16′. Check local stock and the path into the room.</p>
      {[...formats,...config.custom].map(key=><Toggle key={key} checked={!config.disabled.includes(key)} onChange={on=>edit({disabled:on?config.disabled.filter(item=>item!==key):[...config.disabled,key]})}>{format(key)} {config.custom.includes(key)?'· custom':dims(key)[0]>48||dims(key)[1]>144?'· specialty':''}</Toggle>)}
      <form onSubmit={custom} className="insert"><div className="pair"><input placeholder="Width (in)" aria-label="Custom width" required name="size"/><input placeholder="Length (in)" aria-label="Custom length" required name="size"/></div><button className="soft"><Plus/>Add sheet</button>{error&&<small role="alert">{error}</small>}</form>
    </details>
    <Select label="Long edge" value={config.orientation} options={['Auto','Vertical','Horizontal']} onChange={orientation=>edit({orientation})}/>
    <Field label="Drywall & tile spare" value={config.spare} unit="%" onSave={spare=>saveFields({spare})}/>
    <Toggle checked={config.align} onChange={align=>edit({align})}>Align to planned studs</Toggle>
    <details><summary>How sheets are counted</summary><p>Auto compares vertical, horizontal and mixed rows. Each group can reuse rectangular offcuts. Irregular cuts use the full enclosing rectangle. A different layout may use fewer sheets.</p>
    <p>Check thickness, fire rating, fasteners and seam backing. Counts exclude compound, tape, trim, screws and finish gaps.</p></details>
    {data.groups.filter(batch=>!batch.tile).map(batch=><Batch key={batch.prefix} batch={batch} go={go}/>)}
    <details><summary>Areas</summary><Areas data={data} go={go}/></details></>
}
function Ceiling({data,config,edit,saveFields,go}) {
  const tile=config.mode==='tile'
  return <><h2>Ceiling finish</h2><Segments value={config.mode} options={[["walls","Walls only"],["drywall","Drywall"],["tile","Tiles"]]} change={mode=>edit({mode})}/>
    <div className="row">Ceiling footprint <b>{square(data.model.floor)}</b></div>
    {config.mode==='walls'?<p>Ceiling and soffit excluded.</p>:<>
      <Select label="Finish plane" value={config.plane} options={[["reference","Full height"],["boxed","Box in duct"],["dropped","Flat drop"]]} onChange={plane=>edit({plane})}/>
      {config.plane==='dropped'&&<><Field label="Height above floor" value={config.level} onSave={level=>saveFields({level})}/><Toggle checked={config.extend} onChange={extend=>edit({extend})}>Continue walls above ceiling</Toggle></>}
      {tile&&<><h3>Nominal tile grid</h3><div className="pair">{['24x24','24x48'].map(key=>{
        const batch=group([data.ceiling],key,'T',config,true)
        return <button key={key} className="tileChoice" aria-pressed={config.module===key} onClick={()=>edit({module:key})}>{format(key)} · {batch.buy} to buy<small>{batch.full} full · {batch.parts-batch.full} cut</small></button>
      })}</div>
      {config.module==='24x48'&&<Toggle checked={config.across} onChange={across=>edit({across})}>Long side along back wall</Toggle>}
      <Field label="Tiles per pack" unit="pcs" value={config.pack} onSave={pack=>saveFields({pack})}/><p>Grid sizes aren't cut sizes. Check tile edges and suspension clearance.</p><details><summary>Tile counts</summary><p>Centered grid, one tile per opening. No offcut reuse. Counts exclude grid, trim, framing and hangers.</p></details></>}
      <Warn>{data.run.alerts.join(' ')}</Warn>
      {data.groups.slice(1).map(batch=><Batch key={batch.prefix} batch={batch} go={go}/>)}
    </>}
    <details open={config.plane==='boxed'}><summary>Beam & duct measurements</summary><DuctFields {...{run:data.run,config,saveFields}}/></details>
    <button className="link" onClick={()=>go('Drawings','C')}>Open ceiling plan <ArrowRight/></button></>
}
function Wood({data,config,edit,saveFields,go}) {
  const {wood}=data
  return <><h2>Wall framing</h2><p>Turn off walls that already have studs. Drywall still counts. Check the front and door walls.</p>
    {codes.map(id=><Toggle key={id} checked={!config.existing.includes(id)} onChange={on=>edit({existing:on?config.existing.filter(item=>item!==id):[...config.existing,id]})}>Frame {wallName(id).toLowerCase()} <small>{wood.frames[id].existing?'Existing · no lumber':`${wood.frames[id].feet.toFixed(1)} linear ft · ${wood.frames[id].cuts.filter(part=>part.role.includes('stud')||part.role==='Stud').length} studs`}</small></Toggle>)}
    <h3>Studs & plates</h3>
    <Select label="Stud & plate stock" value={config.lumber} options={['2×4','2×6']} onChange={lumber=>edit({lumber})}/>
    <Field label="Spacing on center" value={config.spacing} onSave={spacing=>saveFields({spacing})}/>
    <Select label="Stock length" value={config.stick} options={[96,108,120,144,168,192].map(size=>[size,feet(size)])} onChange={value=>edit({stick:+value})}/>
    <Select label="Top plates" value={config.topPlates} options={[[1,'Single'],[2,'Double']]} onChange={value=>edit({topPlates:+value})}/>
    <Toggle checked={config.treated} onChange={treated=>edit({treated})}>Separate treated bottom plates</Toggle>
    {!config.existing.includes('D')&&<><Select label="Header allowance" options={['2×4','2×6','2×8','2×10','2×12']} value={config.headerType} onChange={headerType=>edit({headerType})}/><Select label="Header plies" value={config.headerPlies} options={[1,2,3]} onChange={value=>edit({headerPlies:+value})}/></>}
    <Field label="Extra blocking" unit="ft" value={config.blocking} onSave={blocking=>saveFields({blocking})}/>
    <Field label="Kerf between cuts" value={config.kerf} onSave={kerf=>saveFields({kerf})}/>
    <Field label="Lumber spare" unit="%" value={config.woodExtra} onSave={woodExtra=>saveFields({woodExtra})}/>
    <h3>{wood.feet.toFixed(1)} linear ft · {wood.buy} boards</h3>
    {wood.warnings.map(message=><Warn key={message}>{message}</Warn>)}
    {wood.stock.map(batch=><details key={woodLabel(batch)}><summary>{woodLabel(batch)}</summary><small>{batch.boards.length} cut sticks + {batch.extra} spares</small><Sticks {...{batch,config}}/></details>)}
    <h3>Wall drawings</h3>{codes.map(id=><button key={id} className="pieceRow wallRow" onClick={()=>go('Drawings',id,null,false,'Framing')}><b>{wallName(id)}</b><small>{wood.frames[id].existing?'Existing':`${wood.frames[id].cuts.length} pieces`}</small><ChevronRight/></button>)}
    <button className="link" onClick={()=>go('Model','B',null,false,'Framing')}>See framing in 3D <ArrowRight/></button>
    <details><summary>Framing assumptions</summary><p>Full-height walls, 1½″ plates and a stud at each end. Bottom plates stop at the door. The frame approximates the rough opening for king and jack studs, a header and short studs.</p><p>No corner laps, backing, joists, ceiling or soffit framing, hardware or fasteners. Verify the opening, supports and structural sizes on site.</p></details></>
}
function Prices({config,saveFields,data:{budget}}) {
  function save(key,value) {
    const prices={...config.prices}
    if(value==null) delete prices[key]
    else prices[key]=value
    saveFields({prices})
  }
  return <>
    <div className="priceResult" aria-live="polite">
      <div className="row"><b>{costTitle(budget)}</b><strong>{money(budget.total)}</strong></div>
      <small>{budget.missing?`${budget.missing} ${budget.missing===1?'item needs':'items need'} a price. `:''}Before tax, labor and accessories.</small>
    </div>
    {budget.lines.map(line=><Field key={line.key} label={line.label} value={line.price} inputMode="decimal" unit="$" optional placeholder="Price" onSave={value=>save(line.key,value)}
      hint={`${line.quantity} ${line.unit}${line.quantity===1?'':'s'}${line.cost!=null?` · ${money(line.cost)}`:''}`}/>)}
    <small>Unit prices save by size and type.</small>
  </>
}

export default function Shopping(props) {
  const {tab='Drywall',setTab,data}=props
  const Component={Drywall,Ceiling,Framing:Wood,Prices}[tab]
  const tile=data.groups.find(batch=>batch.tile)
  const options=useRef(null),edges=useEdges()
  const scrollToForm=()=>{if(window.matchMedia('(max-width:820px)').matches)options.current.scrollIntoView();else options.current.closest('.scroll').scrollTo(0,0)}
  useLayoutEffect(()=>{if(props.tab)scrollToForm()},[props.tab])
  const switchTo=next=>{setTab(next);if(tab===next)scrollToForm()}
  const summary=tab==='Prices'?`${costTitle(data.budget)} · ${money(data.budget.total)}`:`${data.buy} sheets${tile?` · ${tile.buy} tiles`:''} · ${data.wood.buy} boards`
  return <div className="scroll" ref={edges}><main className="workspace store"><div className="sticky"><Buy {...props} setTab={switchTo}/></div><section className="formPage cascade" ref={options}><div className="shopTabs"><Edge/>
    <Segments value={tab} options={['Drywall','Ceiling','Framing','Prices']} change={switchTo}/>
    <button className="phone buyShortcut" onClick={event=>event.currentTarget.closest('.scroll').scrollTo(0,0)}><span aria-live="polite">{summary}</span><span>Buy list <ArrowUp/></span></button>
  </div><Component {...props}/></section></main></div>
}

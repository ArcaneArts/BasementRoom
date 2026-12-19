import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ArrowRight,ArrowUp,ChevronRight,Clipboard,Plus} from 'lucide-react'
import {codes,feet,inch,square,readInches} from './room.js'
import {available,formats,format,dims,group,describe} from './layout.js'
import {estimate} from './surfaces.js'
import {wallName,woodLabel} from './wood.js'
import {Areas,Field,Select,Segments,Toggle,Warn,DuctFields} from './Controls.jsx'
import {Flooring,Prices} from './Flooring.jsx'
import {floorOrder,costSummary,costTitle,money,priceLine} from './materials.js'

export function takeoff(data,config) {
  return ['Basement room',`${square(data.model.floor)} floor · ${inch(config.height)} high`,
    ...(config.flooring?[`Vinyl flooring: ${floorOrder(data.floor,config)}`]:[]),
    ...data.groups.map(batch=>`${groupTitle(batch)}: ${describe(batch)}`),`Wall framing: ${data.wood.feet.toFixed(1)} linear feet`,...data.wood.stock.map(woodLabel),`Already framed: ${config.existing.map(wallName).join(', ')||'None'}`,
    ...data.budget.lines.map(priceLine),costSummary(data.budget),
    'Verify supports, door, duct, electrical and vent access before buying.',...data.run.alerts,...data.wood.warnings].join('\n')
}
export const groupTitle=batch=>({S:'Wall drywall',C:'Ceiling drywall',T:'Ceiling tiles',J:'Soffit drywall'})[batch.prefix]
function Buy({data,config,go,copy,setTab}) {
  const {floor,budget}=data
  const priced=budget.lines.some(line=>line.price!=null)
  return <div className="buy"><div className="row"><h2>Buy list</h2><button className="link" onClick={()=>copy(takeoff(data,config))}><Clipboard/>Copy</button></div>
    <button className="budgetLink" onClick={()=>setTab('Prices')}><span>{priced?`${costTitle(budget)} · ${money(budget.total)}`:'Estimate your total'}{priced&&<small>Before tax{budget.missing?` · ${budget.missing} incomplete`:''}</small>}</span><span>{priced?'Edit':'Add'} prices <ChevronRight/></span></button>
    {config.flooring&&<button className="buyRow" onClick={()=>setTab('Flooring')}><strong>{floor.buy??'?'}</strong><span>Vinyl flooring · boxes<small>{floor.owned} on hand · {floor.required==null?'enter ft² per box':`${floor.required} needed`}</small></span><ChevronRight/></button>}
    {data.groups.map(batch=><button className="buyRow" key={batch.prefix} onClick={()=>go('Drawings',batch.faces[0].id,null,true)}><strong>{batch.buy}</strong><span>{groupTitle(batch)}<small>{format(batch.key)} · {batch.count} used + {batch.extra} spare{batch.packSize>1?` · ${batch.buy/batch.packSize} packs`:''}</small></span><ChevronRight/></button>)}
    {data.wood.stock.map(batch=><button className="buyRow" key={woodLabel(batch)} onClick={()=>setTab('Framing')}><strong>{batch.buy}</strong><span>{batch.type} · {feet(batch.length)}<small>{batch.boards.length} sticks + {batch.extra} spare</small></span><ChevronRight/></button>)}
    <p>{data.buy} drywall sheets total · {data.wood.buy} sticks of lumber. {config.mode!=='walls'?'Wall, ceiling and soffit stock kept separate.':''}</p>
    <Warn><div><b>{data.run.measured?'Check before buying':'Duct footprint still needed'}</b><br/>{data.run.alerts.at(-1)}
      <details><summary>All checks</summary>{data.run.alerts.slice(0,-1).join(' ')} {data.wood.warnings.join(' ')} Verify framing, access openings and vents. <button className="link" onClick={()=>go('Measurements','D')}>Review measurements</button></details></div></Warn>
  </div>
}
function Batch({batch,go}) {
  return <div className="batch"><div className="row"><b>{groupTitle(batch)}</b><button className="link" onClick={()=>go('Drawings',batch.faces[0].id,null,true)}>See cuts <ArrowRight/></button></div>
    <div className="row">Net area <b>{square(batch.coverage)}</b></div><div className="row">Minimum by area <b>{batch.minimum}</b></div>
    <div className="row">Layout · {batch.parts} pieces <b>{batch.count} {batch.tile?'tiles':'sheets'}</b></div>
    <div className="row">Offcuts before spares <b>{square(batch.scrap)}</b></div>
    <div className="row">Purchased area <b>{square(batch.purchased)}</b></div>
    <small>{square(batch.coverage)} ÷ {square(batch.unit)} rounded up gives the area minimum. Layout {batch.count} + {batch.extra} spare{batch.packSize>1?`, rounded to packs of ${batch.packSize}`:''} = {batch.buy} to buy.</small></div>
}
function Drywall({data,config,edit,go}) {
  const [error,fail]=useState('')
  const estimates=useMemo(()=>available(config).map(key=>key===config.stock?data:estimate(data,config,key)),[data,config])
  function custom(event) {
    event.preventDefault()
    try {
      const key=new FormData(event.target).getAll('size').map(readInches).sort((first,second)=>first-second).join('x')
      const message=edit({custom:[...config.custom,key],stock:key})
      if(message) throw Error(message)
      fail('');event.target.reset()
    }catch(error){fail(error.message)}
  }
  return <><h2>Sheet size</h2><p>Choose a row to redraw every panel. Buy counts include spares. Offcuts below exclude unopened spares.</p>
    <div className="compare"><div><small>Sheet</small><small>Layout</small><small>Cuts¹</small><small>Offcuts</small><small>Buy</small></div>
      {estimates.map(result=><button key={result.key} onClick={()=>edit({stock:result.key})} aria-pressed={result.key===config.stock} aria-label={`Choose ${result.key}`}><b>{format(result.key)}</b><span>{result.count}</span><span>{result.parts}</span><span>{(result.scrap/144).toFixed(1)} ft²</span><strong>{result.buy}</strong></button>)}
    </div><small>¹ Installed pieces, including full boards. Longer sheets can reduce seams but need a clear path inside.</small>
    <div className="row"><span>All drywall · {format(config.stock)}</span><b>{data.buy} sheets to buy</b></div>
    <small>{square(data.coverage)} net · {square(data.purchased)} purchased · {data.count} laid out + {data.buy-data.count} spare.</small>
    <details><summary>Available sizes & custom stock</summary>
      <p>Sizes vary by product, not live store inventory. <a href="https://www.americangypsum.com/products/lightroc-lightweight-gypsum-board" target="_blank" rel="noreferrer">American Gypsum</a> lists 54″ at 12′ and 14′. The <a href="https://www.usg.com/content/dam/USG/pdpmovedocuments/sheetrock-ultralight-panels-submittal-en-wb2501.pdf" target="_blank" rel="noreferrer">USG range</a> spans 8–16′. Treat other 54″ combinations as specialty comparisons. Check exact lengths, specifications and transport before buying.</p>
      {[...formats,...config.custom].map(key=><Toggle key={key} checked={!config.disabled.includes(key)} onChange={on=>edit({disabled:on?config.disabled.filter(item=>item!==key):[...config.disabled,key]})}>{format(key)} {config.custom.includes(key)?'· custom':dims(key)[0]>48||dims(key)[1]>144?'· specialty':''}</Toggle>)}
      <form onSubmit={custom} className="insert"><div className="pair"><input placeholder="Width (in)" aria-label="Custom width" required name="size"/><input placeholder="Length (in)" aria-label="Custom length" required name="size"/></div><button className="soft"><Plus/>Add sheet</button>{error&&<small role="alert">{error}</small>}</form>
    </details>
    <Select label="Long edge" value={config.orientation} options={['Auto','Vertical','Horizontal']} onChange={orientation=>edit({orientation})}/>
    <Field label="Drywall & tile spare" value={config.spare} unit="%" onSave={spare=>edit({spare})}/>
    <Toggle checked={config.align} onChange={align=>edit({align})}>Align to planned studs</Toggle>
    <p>Auto compares vertical, horizontal and mixed courses. The planner rotates reusable rectangles within each group. It reserves the full bounding box for irregular cuts. This is a feasible estimate, not a guaranteed minimum.</p>
    {data.groups.filter(batch=>!batch.tile).map(batch=><Batch key={batch.prefix} batch={batch} go={go}/>)}
    <details><summary>All plane areas</summary><Areas data={data} go={go}/></details>
    <p>Verify board type, thickness, fasteners, fire rating, seams and blocking. Compound, tape, trim, screws and finish gaps are not counted.</p></>
}
function Ceiling({data,config,edit,go}) {
  const tile=config.mode==='tile'
  return <><h2>Ceiling finish</h2><Segments value={config.mode} options={[["walls","Walls only"],["drywall","Drywall"],["tile","Tiles"]]} change={mode=>edit({mode})}/>
    <div className="row">Ceiling footprint <b>{square(data.model.floor)}</b></div>
    {config.mode==='walls'?<p>No ceiling or soffit material in this order. Choose a finish to add it.</p>:<>
      <Select label="Finish plane" value={config.plane} options={[["reference","Full height"],["boxed","Box in duct"],["dropped","Flat drop"]]} onChange={plane=>edit({plane})}/>
      {config.plane==='dropped'&&<><Field label="Height above floor" value={config.level} onSave={level=>edit({level})}/><Toggle checked={config.extend} onChange={extend=>edit({extend})}>Continue walls above ceiling</Toggle></>}
      {tile&&<><h3>Nominal tile grid</h3><div className="pair">{['24x24','24x48'].map(key=>{
        const batch=group([data.ceiling],key,'T',config,true)
        return <button key={key} className="tileChoice" aria-pressed={config.module===key} onClick={()=>edit({module:key})}>{format(key)} · {batch.buy} to buy<small>{batch.full} full · {batch.parts-batch.full} cut</small></button>
      })}</div>
      {config.module==='24x48'&&<Toggle checked={config.across} onChange={across=>edit({across})}>Long side along back wall</Toggle>}
      <Field label="Tiles per pack" unit="pcs" value={config.pack} onSave={pack=>edit({pack})}/><p>Balanced borders. One tile per occupied cell, no reuse. Dimensions show grid modules, not finished tile sizes. Verify edge profile, grid layout and suspension clearance. Grid, trim, framing and hangers excluded.</p></>}
      <Warn>{data.run.alerts.join(' ')}</Warn>
      {data.groups.slice(1).map(batch=><Batch key={batch.prefix} batch={batch} go={go}/>)}
    </>}
    <details open={config.plane==='boxed'}><summary>Duct measurements</summary><DuctFields {...{config,edit}}/></details>
    <button className="link" onClick={()=>go('Drawings','C')}>Open ceiling plan <ArrowRight/></button></>
}
function Wood({data,config,edit,go}) {
  const {wood}=data
  return <><h2>Wall framing</h2><p>Estimate for new framing only. The front and door walls look framed in the walkthrough. Confirm which walls to exclude. Drywall still covers existing frames.</p>
    {codes.map(id=><Toggle key={id} checked={!config.existing.includes(id)} onChange={on=>edit({existing:on?config.existing.filter(item=>item!==id):[...config.existing,id]})}>Frame {wallName(id).toLowerCase()} <small>{wood.frames[id].existing?'Existing · no lumber':`${wood.frames[id].feet.toFixed(1)} linear ft · ${wood.frames[id].cuts.filter(part=>part.role.includes('stud')||part.role==='Stud').length} studs`}</small></Toggle>)}
    <h3>Layout assumptions</h3>
    <Select label="Stud & plate stock" value={config.lumber} options={['2×4','2×6']} onChange={lumber=>edit({lumber})}/>
    <Field label="Spacing on center" value={config.spacing} onSave={spacing=>edit({spacing})}/>
    <Select label="Stock length" value={config.stick} options={[96,108,120,144,168,192].map(size=>[size,feet(size)])} onChange={value=>edit({stick:+value})}/>
    <Select label="Top plates" value={config.topPlates} options={[[1,'Single'],[2,'Double']]} onChange={value=>edit({topPlates:+value})}/>
    <Toggle checked={config.treated} onChange={treated=>edit({treated})}>Separate treated bottom plates</Toggle>
    {!config.existing.includes('D')&&<><Select label="Header allowance" options={['2×4','2×6','2×8','2×10','2×12']} value={config.headerType} onChange={headerType=>edit({headerType})}/><Select label="Header plies" value={config.headerPlies} options={[1,2,3]} onChange={value=>edit({headerPlies:+value})}/></>}
    <Field label="Extra blocking" unit="ft" value={config.blocking} onSave={blocking=>edit({blocking})}/>
    <Field label="Kerf between cuts" value={config.kerf} onSave={kerf=>edit({kerf})}/>
    <Field label="Lumber spare" unit="%" value={config.woodExtra} onSave={woodExtra=>edit({woodExtra})}/>
    <h3>{wood.feet.toFixed(1)} linear ft · {wood.buy} sticks</h3>
    {wood.warnings.map(message=><Warn key={message}>{message}</Warn>)}
    {wood.stock.map(batch=><details key={woodLabel(batch)}><summary>{woodLabel(batch)}</summary><small>{batch.boards.length} cut sticks + {batch.extra} spares</small>{batch.boards.map((board,index)=><div key={index} className="row"><b>#{index+1}</b><span>{board.cuts.map(part=>`${part.face} ${part.role} ${inch(part.length)}`).join(' + ')}<small>{inch(Math.max(0,board.left))} left</small></span></div>)}</details>)}
    <button className="link" onClick={()=>go('Model','B',null,false,'Framing')}>See framing in 3D <ArrowRight/></button>
    <p>Assumes 1½″ plate thickness, one end stud per wall end, full room height, no corner laps or backing, and bottom plates clear of the door. A new door uses the frame as an approximate opening with paired kings, jacks, header and short studs. Confirm rough opening, member sizes, joints and all supports on site. Existing joists, ceiling and soffit framing, joint hardware and fasteners are excluded. No structural sizing is implied.</p></>
}
export default function Shopping(props) {
  const {tab='Drywall',setTab,data}=props
  const Component={Drywall,Ceiling,Framing:Wood,Flooring,Prices}[tab]
  const tile=data.groups.find(batch=>batch.tile)
  const options=useRef(null)
  const scrollToForm=()=>{if(window.matchMedia('(max-width:820px)').matches)options.current.scrollIntoView()}
  useLayoutEffect(()=>{if(props.tab)scrollToForm()},[props.tab])
  const switchTo=next=>{setTab(next);if(tab===next)scrollToForm()}
  const summary=tab==='Prices'?`${costTitle(data.budget)} · ${money(data.budget.total)}`:tab==='Flooring'?`${data.floor.target.toFixed(2)} ft² with waste`:`${data.buy} sheets${tile?` · ${tile.buy} tiles`:''} · ${data.wood.buy} sticks`
  return <div className="scroll"><main className="workspace store"><div className="sticky"><h1>Shopping</h1><Buy {...props} setTab={switchTo}/></div><section className="formPage" ref={options}><div className="shopTabs">
    <Segments value={tab} options={['Drywall','Ceiling','Framing',['Flooring','Floor'],'Prices']} change={switchTo}/>
    <button className="phone buyShortcut" onClick={event=>event.currentTarget.closest('.scroll').scrollTo(0,0)}><span aria-live="polite">{summary}</span><span>Buy list <ArrowUp/></span></button>
  </div><Component {...props} switchTo={switchTo}/></section></main></div>
}

import React from 'react'
import {ArrowRight,Box,PanelsTopLeft} from 'lucide-react'
import {Field,Segments,Toggle} from './Controls.jsx'
import {Outline} from './Drawing.jsx'
import {money,units,boxes,costTitle,floorSummary,layoutNote} from './materials.js'

function Price({config,edit,priceKey,label,hint}) {
  function save(value) {
    const prices={...config.prices}
    if(value==null) delete prices[priceKey]
    else prices[priceKey]=value
    return edit({prices})
  }
  return <Field key={priceKey} label={label} hint={hint} value={config.prices[priceKey]} inputMode="decimal" unit="$" optional placeholder="Price" onSave={save}/>
}

function FloorPrice({config,data,edit}) {
  const {floor,budget}=data,{floorUnit}=config
  const line=budget.lines.find(item=>item.key==='floor')
  const cost=floor.boxPrice
  return <div className="floorPrice">
    <Segments options={Object.entries(units).map(([key,unit])=>[key,`Per ${unit}`])} value={floorUnit} change={floorUnit=>edit({floorUnit})}/>
    <Price {...{config,edit}} priceKey={`floor:${floorUnit}`} label={`Price per ${units[floorUnit]}`} hint="Only the selected rate applies"/>
    {floorUnit==='plank'&&<Field label="Planks per box" unit="pcs" inputMode="numeric" optional value={config.planksPerBox} onSave={planksPerBox=>edit({planksPerBox})}/>}
    {cost!=null&&<small>{money(cost)} / box{floor.coverage?` · ${money(cost/floor.coverage)} / ft²`:''}{config.planksPerBox?` · ${money(cost/config.planksPerBox)} / plank`:''}</small>}
    {line&&<div className="row"><span>{floor.buy==null?'Flooring to buy':`${boxes(floor.buy)} to buy`}</span><b>{money(line.cost)}</b></div>}
  </div>
}

export function Flooring(props) {
  const {data,config,edit,go,switchTo}=props,{floor}=data
  const balance=floor.coverage*floor.owned-floor.target
  return <>
    <div className="row"><h2>Vinyl flooring</h2><button className="link" onClick={()=>go('Model','V')}><Box/>3D view</button></div>
    <small>STAINMASTER · 6 mm plank · 22 mil wear layer</small>
    <div className="floorResult" aria-live="polite">
      <strong>{floor.buy==null?'Check the carton label':floor.buy?`Buy ${boxes(floor.buy)}`:'You have enough flooring'}</strong>
      <div>{floorSummary(floor)}</div>
      <small>{(data.model.floor/144).toFixed(2)} ft² floor + {config.floorWaste}% waste = {floor.target.toFixed(2)} ft²</small>
      {floor.coverage!=null&&<small>{(floor.owned*floor.coverage).toFixed(2)} ft² on hand · {Math.abs(balance).toFixed(2)} ft² {balance<0?'short':'extra'}</small>}
    </div>
    <Field label="Coverage per box" unit="ft²" inputMode="decimal" optional value={config.boxArea} hint={config.boxArea==null&&floor.coverage?`Calculated: ${floor.coverage.toFixed(2)} ft²`:'Use the ft² on the label'} onSave={boxArea=>edit({boxArea})}/>
    <Field label="Boxes on hand" unit="boxes" inputMode="numeric" value={floor.owned} onSave={owned=>edit({owned})}/>
    <Field label="Waste allowance" unit="%" inputMode="decimal" value={config.floorWaste} onSave={floorWaste=>edit({floorWaste})}/>
    <Toggle checked={config.flooring} onChange={flooring=>edit({flooring})}>Include in buy list & cost</Toggle>
    <div className="row"><h3>Floor price</h3><button className="link" onClick={()=>switchTo('Prices')}>All prices <ArrowRight/></button></div>
    <FloorPrice {...props}/>
    <div className="row diagramTitle"><h3>Plank layout</h3><button className="link" onClick={()=>go('Drawings','V')}><PanelsTopLeft/>Drawing</button></div>
    <button className="mini floorPreview" onClick={()=>go('Drawings','V')} aria-label="Open plank layout"><Outline face={floor.face} small/></button>
    <small>{layoutNote(floor)}. Enter both dimensions to match your planks.</small>
    <Field label="Plank width" optional value={config.plankWidth} onSave={plankWidth=>edit({plankWidth})}/>
    <Field label="Plank length" optional value={config.plankLength} onSave={plankLength=>edit({plankLength})}/>
    {config.floorUnit!=='plank'&&<Field label="Planks per box" unit="pcs" inputMode="numeric" optional value={config.planksPerBox} onSave={planksPerBox=>edit({planksPerBox})}/>}
    <Segments value={config.floorAcross} options={[[false,'Back to front'],[true,'Left to right']]} change={floorAcross=>edit({floorAcross})}/>
    <p>Box counts use label coverage, or plank size × planks per box if coverage is blank. The one-third stagger is a preview, not a cut list. Check joint spacing and expansion gaps before cutting.</p>
  </>
}

export function Prices(props) {
  const {config,edit,data,switchTo}=props,{budget,floor}=data
  return <>
    <h2>Material prices</h2>
    <div className="floorResult" aria-live="polite">
      <div className="row"><b>{costTitle(budget)}</b><strong>{money(budget.total)}</strong></div>
      <small>{budget.missing?`${budget.missing} incomplete. Unpriced or unknown quantities aren’t included.`:'Includes spares. Excludes tax, accessories and labor.'}</small>
      {budget.project!=null&&budget.project!==budget.total&&<div className="row">With flooring already owned <b>{money(budget.project)}</b></div>}
    </div>
    {budget.lines.filter(line=>line.key!=='floor').map(line=><Price key={line.key} {...{config,edit}} priceKey={line.key} label={line.label} hint={`${line.quantity} × price per ${line.unit} · ${money(line.cost)}`}/>)}
    <div className="row diagramTitle"><h3>Vinyl flooring</h3><button className="link" onClick={()=>switchTo('Flooring')}>Box details <ArrowRight/></button></div>
    {config.flooring?<><small>{floorSummary(floor)}</small>
      <Field label="Coverage per box" unit="ft²" inputMode="decimal" optional value={config.boxArea} hint={config.boxArea==null&&floor.coverage?`Calculated: ${floor.coverage.toFixed(2)} ft²`:null} onSave={boxArea=>edit({boxArea})}/>
      <FloorPrice {...props}/></>:<small>Not in this order.</small>}
    <p>Prices are saved by size and type. Clear a price to leave it out. The remaining cost only counts boxes you still need to buy.</p>
  </>
}

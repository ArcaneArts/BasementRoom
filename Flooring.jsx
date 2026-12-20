import React from 'react'
import {ArrowRight,Box,PanelsTopLeft} from 'lucide-react'
import {Field,Segments,Toggle} from './Controls.jsx'
import {Outline} from './Drawing.jsx'
import {money,units,boxes,costTitle,floorSummary,layoutNote} from './materials.js'

function Price({config,saveFields,priceKey,label,hint}) {
  function save(value) {
    const prices={...config.prices}
    if(value==null) delete prices[priceKey]
    else prices[priceKey]=value
    saveFields({prices})
  }
  return <Field key={priceKey} label={label} hint={hint} value={config.prices[priceKey]} inputMode="decimal" unit="$" optional placeholder="Price" onSave={save}/>
}

function FloorPrice({config,data,edit,saveFields}) {
  const {floor,budget}=data,{floorUnit}=config
  const line=budget.lines.find(item=>item.key==='floor')
  const cost=floor.boxPrice
  return <div className="floorPrice">
    <Segments options={Object.entries(units).map(([key,unit])=>[key,`Per ${unit}`])} value={floorUnit} change={floorUnit=>edit({floorUnit})}/>
    <Price {...{config,saveFields}} priceKey={`floor:${floorUnit}`} label={`Price per ${units[floorUnit]}`}/>
    {floorUnit==='plank'&&<Field label="Planks per box" unit="pcs" inputMode="numeric" optional value={config.planksPerBox} onSave={planksPerBox=>saveFields({planksPerBox})}/>}
    {cost!=null&&<small>{[floorUnit!=='box'&&`${money(cost)}/box`,floorUnit!=='area'&&floor.coverage&&`${money(cost/floor.coverage)}/ft²`,floorUnit!=='plank'&&config.planksPerBox&&`${money(cost/config.planksPerBox)}/plank`].filter(Boolean).join(' · ')}</small>}
    {line&&line.cost!=null&&<div className="row"><span>{boxes(floor.buy)} to buy</span><b>{money(line.cost)}</b></div>}
  </div>
}

export function Flooring(props) {
  const {data,config,edit,saveFields,go,switchTo}=props,{floor}=data
  const balance=floor.coverage*floor.owned-floor.target
  return <>
    <div className="row"><h2>Vinyl flooring</h2><button className="link" onClick={()=>go('Model','V')}><Box/>3D view</button></div>
    <small>STAINMASTER · 6 mm plank · 22 mil wear layer</small>
    <div className="floorResult" aria-live="polite">
      <strong>{floor.buy==null?'Enter coverage per box':floor.buy?`Buy ${boxes(floor.buy)}`:'You have enough flooring'}</strong>
      <div>{floor.required==null?floorSummary(floor):`${boxes(floor.required)} needed · ${floor.owned} on hand`}</div>
      <small>{(data.model.floor/144).toFixed(2)} ft² floor + {config.floorWaste}% waste = {floor.target.toFixed(2)} ft²</small>
      {floor.coverage!=null&&<small>{(floor.owned*floor.coverage).toFixed(2)} ft² on hand · {Math.abs(balance).toFixed(2)} ft² {balance<0?'short':'extra'}</small>}
    </div>
    <Field label="Coverage per box" unit="ft²" inputMode="decimal" optional value={config.boxArea} hint={config.boxArea==null?(floor.coverage?`Calculated: ${floor.coverage.toFixed(2)} ft²`:'From the carton label'):null} onSave={boxArea=>saveFields({boxArea})}/>
    <Field label="Boxes on hand" unit="boxes" inputMode="numeric" value={floor.owned} onSave={owned=>saveFields({owned})}/>
    <Field label="Waste allowance" unit="%" inputMode="decimal" value={config.floorWaste} onSave={floorWaste=>saveFields({floorWaste})}/>
    <Toggle checked={config.flooring} onChange={flooring=>edit({flooring})}>Include in buy list & cost</Toggle>
    <div className="row"><h3>Floor price</h3><button className="link" onClick={()=>switchTo('Prices')}>All prices <ArrowRight/></button></div>
    <FloorPrice {...props}/>
    <div className="row diagramTitle"><h3>Plank layout</h3><button className="link" onClick={()=>go('Drawings','V')}><PanelsTopLeft/>Drawing</button></div>
    <button className="mini floorPreview" onClick={()=>go('Drawings','V')} aria-label="Open plank layout"><Outline face={floor.face} small/></button>
    <small>{layoutNote(floor)}</small>
    <Field label="Plank width" optional value={config.plankWidth} onSave={plankWidth=>saveFields({plankWidth})}/>
    <Field label="Plank length" optional value={config.plankLength} onSave={plankLength=>saveFields({plankLength})}/>
    {config.floorUnit!=='plank'&&<Field label="Planks per box" unit="pcs" inputMode="numeric" optional value={config.planksPerBox} onSave={planksPerBox=>saveFields({planksPerBox})}/>}
    <Segments value={config.floorAcross} options={[[false,'Back to front'],[true,'Left to right']]} change={floorAcross=>edit({floorAcross})}/>
    <p>⅓ stagger preview. Check joint spacing and expansion gaps before cutting.</p>
    <details><summary>Box counts</summary><p>Use the carton coverage when available. Otherwise, each box covers one plank's area × planks per box.</p></details>
  </>
}

export function Prices(props) {
  const {config,saveFields,data,switchTo}=props,{budget,floor}=data
  return <>
    <div className="floorResult" aria-live="polite">
      <div className="row"><b>{costTitle(budget)}</b><strong>{money(budget.total)}</strong></div>
      <small>{budget.missing?`${budget.missing} ${budget.missing===1?'item needs':'items need'} a price or quantity. `:''}Before tax, labor and accessories.</small>
      {budget.project!=null&&budget.project!==budget.total&&<div className="row">Including boxes on hand <b>{money(budget.project)}</b></div>}
    </div>
    {budget.lines.filter(line=>line.key!=='floor').map(line=><Price key={line.key} {...{config,saveFields}} priceKey={line.key} label={line.label} hint={`${line.quantity} ${line.unit}${line.quantity===1?'':'s'}${line.cost!=null?` · ${money(line.cost)}`:''}`}/>)}
    <div className="row diagramTitle"><h3>Vinyl flooring</h3><button className="link" onClick={()=>switchTo('Flooring')}>Box details <ArrowRight/></button></div>
    {config.flooring?<><small>{floorSummary(floor)}</small>
      <Field label="Coverage per box" unit="ft²" inputMode="decimal" optional value={config.boxArea} hint={config.boxArea==null&&floor.coverage?`Calculated: ${floor.coverage.toFixed(2)} ft²`:null} onSave={boxArea=>saveFields({boxArea})}/>
      <FloorPrice {...props}/></>:<small>Not in this order.</small>}
    <small>Unit prices save by size and type.</small>
  </>
}

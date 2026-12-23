import React from 'react'
import {Plan,Outline,vertices} from './Drawing.jsx'
import {inch,square} from './room.js'
import {woodLabel,wallName} from './wood.js'
import {precision,describe} from './layout.js'
import {groupTitle} from './Shopping.jsx'
import {costSummary,priceLine} from './materials.js'
import {layoutNote,oak,plankSize} from './floor.js'

function LumberRows({batch}) {
  const rows=[]
  for(const [index,board] of batch.boards.entries()) {
    const description=board.cuts.map(part=>`${wallName(part.face)} ${part.role} ${inch(part.length)}`).join(' + ')
    if(rows.at(-1)?.description===description) rows.at(-1).end=index+1
    else rows.push({start:index+1,end:index+1,description})
  }
  return <><h2>{woodLabel(batch)}</h2><p>{batch.boards.length} in use + {batch.extra} spare. Each row lists the cuts on one stick, repeated for each number shown.</p>
    {rows.map(({start,end,description})=><div className="printRow" key={start}><b>#{start}{end!==start?`–${end} · ${end-start+1} sticks`:''}</b>{description}</div>)}
  </>
}

export function Report({data,config}) {
  const sheets=data.sheets.filter(sheet=>!sheet.id.startsWith('T'))
  return <div className="report">
    <section><h1>Basement · supply list</h1><p>{square(data.model.floor)} floor · {inch(data.model.perimeter)} perimeter · {inch(config.height)} height</p>
      <h2>Board & tile</h2>{data.groups.map(batch=><div className="printRow" key={batch.prefix}><b>{groupTitle(batch)}</b>{describe(batch)}<small>{square(batch.coverage)} net · {square(batch.scrap)} offcuts before spares</small></div>)}
      <p>{data.buy} drywall sheets in total · {square(data.coverage)} to cover · {config.spare}% spare allowance per material group.</p>
      <h2>Wall framing</h2>{data.wood.stock.map(batch=><div className="printRow" key={woodLabel(batch)}><b>{woodLabel(batch)}</b>{batch.boards.length} cut + {batch.extra} spare</div>)}
      <p>{data.wood.feet.toFixed(1)} linear ft · {inch(config.spacing)} spacing · {config.topPlates} top plate(s). Existing: {config.existing.map(wallName).join(', ')||'None'}.</p>
      <h2>Before buying</h2><p>{data.run.alerts.join(' ')} {data.wood.warnings.join(' ')}</p>
      <p>Verify all dimensions, header and stud supports, electrical access, vents and sheet specifications. No grid, hardware, ceiling framing or finishing supplies included. Tile dimensions are grid modules. This is an estimate, not structural guidance.</p>
      <h2>Tape checks · measured vs. modeled</h2>
      {data.model.checks.map(check=><div key={check.label} className="printRow"><b>{check.label}</b>{inch(check.observed)} tape · {check.actual.toFixed(2)}″ model</div>)}
      <p>The door reading may not start at the midpoint. Check the clipped corner and both returns before cutting.</p>
    </section>
    <section><h1>Material costs</h1>
      {data.budget.lines.map(line=><div className="printRow" key={line.key}>{priceLine(line)}</div>)}
      <p><b>{costSummary(data.budget)}</b></p>
      <p>Includes spares. Excludes flooring, unknown prices, labor and accessories.</p>
      <h2>{oak.brand} {oak.name} · {plankSize}</h2><p>{layoutNote(data.floor)}</p>
      <Outline face={data.floor.face}/><p>Rows run parallel to the door wall. {data.floor.checkCuts?'Adjust short pieces or close joints before cutting.':'Verify the gap and stagger on site.'}</p>
    </section>
    <section><h1>Floor plan</h1><p>Back at top · A back left, B back right, C right joint, D front joint, E front left. Assumed door swing.</p><Plan model={data.model}/>
      {[...data.walls,data.ceiling,...data.soffit].map(face=><div className="printRow" key={face.id}><b>{face.name}</b>{square(face.gross)} gross · {square(face.net)} net</div>)}
      <p>Entry from front: {inch(data.model.diagonal-data.model.jamb-config.door)} + {inch(config.door)} frame + {inch(data.model.jamb)}. Measured diagonal ≈51″. Frame height {inch(config.head)}.</p>
      <h2>Heights and duct footprint</h2>
      <p>Ceiling {inch(config.height)} · beam underside {inch(config.beam)} · duct underside {inch(config.underside)} far from the door, {inch(config.undersideDoor)} near it · lowest pipe {inch(config.pipe)} · top of door {inch(config.leaf)} · finish thickness {inch(config.buildUp)}.</p>
      <p>{data.run.measured?`From back left: ${inch(config.runX)} right, ${inch(config.runY)} forward. Run ${inch(config.runLength)} at ${config.angle}° clockwise from right, width ${inch(config.runWidth)}.`:'Beam, duct and pipe distances from the front wall come from the scan, give or take an inch. No box is included in this order.'}</p>
      <p>{data.run.dropped?`Dropped to ${inch(data.level)}. Walls ${config.extend?'continue above':'stop at'} the ceiling.`:data.run.boxed?`Box underside ${inch(data.run.bottom)}.`:config.mode==='walls'?'Walls only. No ceiling material included.':'Full-height reference. No boxing included.'}</p>
    </section>
    {data.faces.map(face=><section key={face.id}><h1>{face.name} · {square(face.net)}</h1><p>{face.caption}. {face.up?'Coordinates from lower left.':'Coordinates from back left, toward front.'} All lengths in inches.</p><Outline face={face} ghost={face.id==='C'&&data.run.measured?data.run.footprint:null} above={face.id==='C'?data.run.above:null}/>
      {face.pieces.map(part=><div className="printRow" key={part.id}><b>{part.id} ← {part.sheet}</b>{precision(part)} · origin {inch(part.left)}, {inch(part.top)}{Math.abs(part.area-part.width*part.height)>1e-5&&<small>{vertices(part.poly)}</small>}</div>)}
    </section>)}
    {sheets.map((sheet,index)=>index%2===0?<section key={sheet.id}><h1>Stock cuts</h1><p>From top left, right and down. Hatching marks scrap. Check irregular edges on the installed drawing.</p>
      {sheets.slice(index,index+2).map(item=><div className="printCut" key={item.id}><Outline face={item} stock/><div><h2>{item.name}</h2>{item.pieces.map(part=><div className="printRow" key={part.id}><b>{part.id} {part.rotate?'· 90°':''}</b>{inch(part.cutBox.width)} × {inch(part.cutBox.height)}<small>At {inch(part.cutBox.left)}, {inch(part.cutBox.top)}</small></div>)}</div></div>)}
    </section>:null)}
    {data.wood.stock.length>0&&<section><h1>Wall framing · cut list</h1><p>{inch(config.kerf)} between cuts. Allow for blocking and corner details. Verify stud centers, plate splices and the door rough opening before cutting.</p>{data.wood.stock.map(batch=><LumberRows key={woodLabel(batch)} batch={batch}/>)}</section>}
  </div>
}

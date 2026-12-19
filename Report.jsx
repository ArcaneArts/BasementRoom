import React from 'react'
import {Plan,Outline,vertices} from './Drawing.jsx'
import {inch,square,area,rect} from './room.js'
import {woodLabel,wallName} from './wood.js'
import {precision,describe} from './layout.js'
import {groupTitle} from './Shopping.jsx'

export function Report({data,config}) {
  return <div className="report">
    <section><h1>Basement · supply list</h1><p>{square(data.model.floor)} floor · {inch(data.model.perimeter)} perimeter · {inch(config.height)} height</p>
      <h2>Board & tile</h2>{data.groups.map(batch=><div className="printRow" key={batch.prefix}><b>{groupTitle(batch)}</b>{describe(batch)}<small>{square(batch.coverage)} net · {square(batch.scrap)} offcuts before spares</small></div>)}
      <h2>Wall framing</h2>{data.wood.stock.map(batch=><div className="printRow" key={woodLabel(batch)}><b>{woodLabel(batch)}</b>{batch.boards.length} cut + {batch.extra} spare</div>)}
      <p>{data.wood.feet.toFixed(1)} linear ft · {inch(config.spacing)} spacing · {config.topPlates} top plate(s). Existing: {config.existing.map(wallName).join(', ')||'None'}.</p>
      <h2>Before buying</h2><p>{data.run.alerts.join(' ')} {data.wood.warnings.join(' ')}</p>
      <p>Verify all dimensions, header and stud supports, electrical access, vents and sheet specifications. No grid, hardware, ceiling framing or finishing supplies included. Tile dimensions are grid modules. This is an estimate, not structural guidance.</p>
    </section>
    <section><h1>Floor plan</h1><p>Back at top · A back left, B back right, C right joint, D front joint, E front left. Assumed door swing.</p><Plan model={data.model}/>
      {[...data.walls,data.ceiling,...data.soffit].map(face=><div className="printRow" key={face.id}><b>{face.name}</b>{square(face.gross)} gross · {square(face.net)} net</div>)}
      <p>Entry from front: {inch(data.model.diagonal-data.model.jamb-config.door)} + {inch(config.door)} frame + {inch(data.model.jamb)}. Measured diagonal ≈51″. Frame height {inch(config.head)}.</p>
    </section>
    {data.faces.map(face=><section key={face.id}><h1>{face.name} · {square(face.net)}</h1><p>{face.caption}. {face.up?'Coordinates from lower left.':'Coordinates from back left, toward front.'} All lengths in inches.</p><Outline face={face} ghost={face.id==='C'?data.run.footprint:null}/>
      {face.pieces.map(part=><div className="printRow" key={part.id}><b>{part.id} ← {part.sheet}</b>{precision(part)} · origin {inch(part.left)}, {inch(part.top)}{Math.abs(part.area-part.width*part.height)>1e-5&&<small>{vertices(part.poly)}</small>}</div>)}
    </section>)}
    {data.sheets.filter(sheet=>!sheet.id.startsWith('T')).map((sheet,index)=>index%2===0?<section key={sheet.id}><h1>Stock cuts</h1><p>From top left, right and down. Hatching marks scrap. Check irregular edges on the installed drawing.</p>
      {data.sheets.filter(item=>!item.id.startsWith('T')).slice(index,index+2).map(item=><div className="printCut" key={item.id}><Outline face={item} stock/><div><h2>{item.name}</h2>{item.pieces.map(part=><div className="printRow" key={part.id}><b>{part.id} {part.rotate?'· 90°':''}</b>{inch(part.cutBox.width)} × {inch(part.cutBox.height)}<small>At {inch(part.cutBox.left)}, {inch(part.cutBox.top)}</small></div>)}</div></div>)}
    </section>:null)}
    {data.wood.stock.map(batch=><section key={woodLabel(batch)}><h1>{woodLabel(batch)}</h1><p>{batch.extra} unopened spares · {inch(config.kerf)} between cuts</p>{batch.boards.map((board,index)=><div className="printRow" key={index}><b>#{index+1}</b>{board.cuts.map(part=>`${wallName(part.face)} ${part.role} ${inch(part.length)}`).join(' + ')}</div>)}</section>)}
  </div>
}

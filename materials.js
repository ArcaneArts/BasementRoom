import {area,bounds,clip,epsilon,feet,inch,rect} from './room.js'
import {format,grid} from './layout.js'

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
export const money=value=>value==null?'—':currency.format(value)
export const units={box:'box',area:'ft²',plank:'plank'}
export const boxes=count=>`${count} ${count===1?'box':'boxes'}`
const cents=value=>Math.round((value+Number.EPSILON)*100+1e-7)

export function validateMaterials(config) {
  const {prices,plankWidth,plankLength,planksPerBox,owned}=config
  if(!Number.isInteger(owned)||planksPerBox!=null&&!Number.isInteger(planksPerBox)) throw Error('Enter a whole number of boxes or planks.')
  if(plankWidth!=null&&plankWidth<2 || plankLength!=null&&plankLength<6) throw Error('Use a plank at least 2″ wide and 6″ long.')
  if(!prices||typeof prices!=='object'||Array.isArray(prices)||Object.values(prices).some(value=>!Number.isFinite(value)||value<0||value>100000)) throw Error('Enter a unit price from $0 to $100,000, or clear the price.')
}

function plankLayout(model,length,width,across) {
  const {left,top,width:wide,height:tall}=model.box
  const cross=across?tall:wide,run=across?wide:tall
  const edges=grid(cross,width,true)
  const pieces=[]
  for(let row=0;row<edges.length-1;row++) {
    const strip=edges[row+1]-edges[row]
    for(let start=-(row%3)*length/3;start<run-epsilon;start+=length) {
      const plank=across?rect(length,strip,left+start,top+edges[row]):rect(strip,length,left+edges[row],top+start)
      for(const poly of clip([model.points],plank)) {
        const size=area([poly])
        if(size>epsilon) pieces.push({id:`V${String(pieces.length+1).padStart(2,'0')}`,face:'V',row:row+1,poly,...bounds(poly[0]),area:size})
      }
    }
  }
  return pieces
}

export function flooring(model,config) {
  const {boxArea,owned,plankWidth,plankLength,planksPerBox,floorAcross,floorWaste,floorUnit,prices}=config
  const exact=plankWidth!=null&&plankLength!=null
  const length=plankLength??48,width=plankWidth??7
  const coverage=boxArea??(exact&&planksPerBox?length*width*planksPerBox/144:null)
  const target=model.floor/144*(1+floorWaste/100)
  const required=coverage?Math.ceil(target/coverage-1e-10):null
  const buy=coverage?Math.max(0,required-owned):null
  const threshold=owned?Math.ceil(target/owned*100-1e-8)/100:null
  const unitPrice=prices[`floor:${floorUnit}`]??null
  const multiplier={box:1,area:coverage,plank:planksPerBox}[floorUnit]
  const boxPrice=unitPrice!=null&&multiplier!=null?cents(unitPrice*multiplier)/100:null
  const face={id:'V',name:'Flooring',plan:true,box:model.box,outline:model.points,shape:[[model.points]],gross:model.floor,net:model.floor,
    orientation:floorAcross?'Across':'Lengthwise',caption:'Back ↑  ·  plank preview',map:point=>[...point,0],pieces:plankLayout(model,length,width,floorAcross)}
  return {face,exact,length,width,coverage,target,required,buy,threshold,boxPrice,unitPrice,owned}
}

export function floorSummary(floor) {
  if(floor.required==null) return `${boxes(floor.owned)} on hand · ${floor.threshold?`need ≥ ${floor.threshold.toFixed(2)} ft²/box`:'enter ft² per box'}`
  return `${boxes(floor.required)} needed · ${floor.owned} on hand · ${floor.buy} to buy`
}

export const layoutNote=floor=>`${floor.exact?'Entered size':'Preview only'} · ${inch(floor.width)} × ${inch(floor.length)} planks`
export const floorOrder=(floor,config)=>`${floor.target.toFixed(2)} ft² with ${config.floorWaste}% waste${floor.coverage?` · ${floor.coverage.toFixed(2)} ft²/box`:''} · ${floorSummary(floor)}`
export const priceLine=line=>`${line.label}: ${line.quantity??'?'} × ${line.price==null?'unpriced':money(line.price)} per ${line.unit} = ${money(line.cost)}`

export function budget(data,config) {
  const {floor,wood,groups}=data
  const lines=[]
  function add(key,label,unit,quantity,price=config.prices[key]??null,needed=quantity) {
    const cost=count=>count===0?0:count==null||price==null?null:cents(price*count)/100
    lines.push({key,label,unit,quantity,price,cost:cost(quantity),value:cost(needed)})
  }
  if(config.flooring) add('floor','Vinyl flooring','box',floor.buy,floor.boxPrice,floor.required)
  add(`board:${config.stock}`,`Drywall · ${format(config.stock)}`,'sheet',data.buy)
  const tiles=groups.find(group=>group.tile)
  if(tiles) add(`tile:${tiles.key}`,`Ceiling tile · ${format(tiles.key)}`,'tile',tiles.buy)
  for(const batch of wood.stock) add(`wood:${batch.type}:${batch.length}`,`${batch.type} · ${feet(batch.length)}`,'board',batch.buy)
  const total=field=>lines.reduce((sum,line)=>sum+cents(line[field]??0),0)/100
  const missing=lines.filter(line=>line.cost==null).length
  return {lines,missing,total:total('cost'),project:lines.some(line=>line.value==null)?null:total('value')}
}

export const costTitle=estimate=>estimate.missing?'Priced subtotal':'Remaining cost'
export function costSummary(estimate) {
  return `${costTitle(estimate)}: ${money(estimate.total)} before tax${estimate.missing?` · ${estimate.missing} incomplete`:''}${estimate.project!=null&&estimate.project!==estimate.total?` · Project value ${money(estimate.project)}`:''}`
}

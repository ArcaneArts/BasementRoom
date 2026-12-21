import {feet} from './room.js'
import {format} from './layout.js'

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
export const money=value=>value==null?'—':currency.format(value)
const cents=value=>Math.round((value+Number.EPSILON)*100+1e-7)

export function validateMaterials({prices}) {
  if(!prices||typeof prices!=='object'||Array.isArray(prices)||Object.values(prices).some(value=>!Number.isFinite(value)||value<0||value>100000)) throw Error('Enter a unit price from $0 to $100,000, or clear the price.')
}

export const priceLine=line=>`${line.label}: ${line.quantity} × ${line.price==null?'unpriced':money(line.price)} per ${line.unit} = ${money(line.cost)}`

export function budget(data,config) {
  const lines=[]
  function add(key,label,unit,quantity) {
    const price=config.prices[key]??null
    const cost=quantity===0?0:price==null?null:cents(price*quantity)/100
    lines.push({key,label,unit,quantity,price,cost})
  }
  add(`board:${config.stock}`,`Drywall · ${format(config.stock)}`,'sheet',data.buy)
  const tiles=data.groups.find(group=>group.tile)
  if(tiles) add(`tile:${tiles.key}`,`Ceiling tile · ${format(tiles.key)}`,'tile',tiles.buy)
  for(const batch of data.wood.stock) add(`wood:${batch.type}:${batch.length}`,`${batch.type} · ${feet(batch.length)}`,'board',batch.buy)
  const total=lines.reduce((sum,line)=>sum+cents(line.cost??0),0)/100
  const missing=lines.filter(line=>line.cost==null).length
  return {lines,missing,total}
}

export const costTitle=estimate=>estimate.missing?'Priced subtotal':'Material cost'
export function costSummary(estimate) {
  return `${costTitle(estimate)}: ${money(estimate.total)} before tax${estimate.missing?` · ${estimate.missing} incomplete`:''}`
}

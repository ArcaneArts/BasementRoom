import test from 'node:test'
import assert from 'node:assert/strict'
import {area,bounds,clip,exclude,initial,readInches,rect,room} from '../room.js'
import {formats,group} from '../layout.js'
import {plan} from '../surfaces.js'

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,`${actual} differs from ${expected}`)
const make=changes=>plan({...initial,...changes})
const boxed={mode:'drywall',plane:'boxed',runX:0,runY:120,runLength:70,runWidth:18,buildUp:1.5}

test('field geometry and working dimensions remain distinct',()=>{
  const {model,groups}=make({})
  assert.deepEqual(model.points,[[0,0],[131,0],[131,128],[91,158],[0,158]])
  assert.deepEqual(model.checks.map(item=>+item.actual.toFixed(2)),[50,6,9,205.24,134.39,162.98,181.01])
  assert.equal(model.perimeter,558)
  assert.equal(model.floor,20098)
  assert.equal(model.perimeter*95,53010)
  assert.equal(area([model.opening]),2887.5)
  assert.equal(groups[0].coverage,50122.5)
  assert.equal(room({...initial,anchor:'right',offset:9.5}).jamb,9.5)
  assert.equal(readInches('9 1/2'),9.5)
  assert.equal(readInches('3/4'),.75)
  assert.throws(()=>readInches('12/0'))
  assert.throws(()=>make({door:47}),/exceed/)
})

test('flooring preview clips every row and never guesses box coverage',()=>{
  const base=make({})
  assert.equal(base.floor.buy,null)
  assert.equal(base.floor.threshold,19.20)
  assert.equal(base.floor.required,null)
  for(const floorAcross of [true,false]) {
    const {floor,model}=make({floorAcross,rightAngle:88,plankWidth:7.25,plankLength:48})
    inside([[model.points]],floor.face.pieces.map(part=>part.poly))
    assert.equal(floor.buy,null)
  }
  assert.equal(make({boxArea:19.19}).floor.buy,1)
  assert.equal(make({boxArea:19.2}).floor.buy,0)
  assert.equal(make({boxArea:20,owned:0}).floor.buy,8)
  assert.equal(make({boxArea:20,owned:10}).floor.buy,0)
  assert.equal(make({boxArea:20,floorWaste:0}).floor.required,7)
  assert.equal(make({plankWidth:6,plankLength:48,planksPerBox:8}).floor.coverage,16)
  assert.throws(()=>make({owned:1.2}),/whole/)
  assert.throws(()=>make({boxArea:0}),/boxArea/)
})

test('costs follow live stock, price basis and whole box purchases',()=>{
  const prices={'floor:box':42.99,'floor:area':2.5,'floor:plank':3,'board:48x96':12.5,'wood:2×4:96':4,'wood:2×4 treated:96':6}
  const setup={prices,boxArea:16,planksPerBox:8}
  const {budget,floor}=make(setup)
  assert.equal(floor.required,10)
  assert.equal(floor.buy,2)
  assert.equal(budget.total,468.98)
  assert.equal(budget.project,812.9)
  assert.equal(budget.missing,0)
  assert.equal(make({...setup,floorUnit:'area'}).budget.total,463)
  assert.equal(make({...setup,floorUnit:'plank'}).budget.total,431)
  assert.equal(make({...setup,owned:20}).budget.total,383)
  assert.equal(make({...setup,stock:'48x120'}).budget.missing,1)
  assert.equal(make({...setup,mode:'tile'}).budget.missing,1)
  assert.equal(make({...setup,mode:'drywall'}).budget.total,556.48)
  assert.equal(make({...setup,flooring:false}).budget.total,383)
  assert.equal(make({prices}).budget.missing,1)
  assert.throws(()=>make({prices:{sample:-5}}),/price/)
})

test('one sheet, boundary crossing, and genuine offcut reuse',()=>{
  const sample=widths=>group(widths.map((wide,index)=>({id:`A${index}`,shape:[rect(wide,95)],box:bounds(rect(wide,95)[0])})),'48x96','S',initial)
  assert.equal(sample([48]).count,1)
  assert.equal(sample([48.125]).count,2)
  assert.equal(sample([20,28]).count,1)
  assert.equal(sample([20,28.25]).count,2)
  for(const [module,count] of [['24x48',4],['24x24',8]]) {
    const tile=group([{id:'C',shape:[rect(48,96)],box:bounds(rect(48,96)[0])}],module,'T',{...initial,across:false},true)
    assert.equal(tile.count,count)
    assert.equal(tile.full,count)
  }
})

function inside(target,parts) {
  close(area(target),parts.reduce((sum,poly)=>sum+area([poly]),0))
  for(const [index,part] of parts.entries()) {
    close(area(exclude(part,target)),0)
    for(const other of parts.slice(index+1)) close(area(clip(part,other)),0)
  }
}
function verify(data) {
  const installed=data.faces.flatMap(face=>face.pieces)
  assert.equal(new Set(installed.map(part=>part.id)).size,installed.length)
  for(const face of data.faces) inside(face.shape,face.pieces.map(part=>part.poly))
  assert.equal(data.sheets.flatMap(sheet=>sheet.pieces).length,installed.length)
  for(const sheet of data.sheets) {
    const stock=rect(sheet.box.width,sheet.box.height)
    for(const [index,part] of sheet.pieces.entries()) {
      close(area([part.cut]),part.area)
      close(area(exclude(part.cut,stock)),0)
      for(const other of sheet.pieces.slice(index+1)) close(area(clip(part.cut,other.cut)),0)
      assert.equal(part.sheet,sheet.id)
    }
  }
  for(const batch of data.groups) {
    assert.equal(batch.count,batch.sheets.length)
    assert.ok(batch.buy>=batch.count && batch.count>=batch.minimum)
    close(batch.coverage+batch.scrap,batch.unit*batch.count)
    close(batch.purchased,batch.buy*batch.unit)
  }
}
test('all catalog plans cover exactly once, stay inside stock and match counts',()=>{
  for(const stock of formats) for(const orientation of ['Auto','Vertical','Horizontal']) verify(make({stock,orientation,mode:'drywall'}))
  verify(make({custom:['42x100'],stock:'42x100',rightAngle:88,leftAngle:91,mode:'tile',pack:6}))
  verify(make({...boxed,mode:'tile',angle:4,access:[{face:'B',label:'Panel',left:10,top:20,width:20,height:18}]}))
  verify(make({supports:{B:[12,28,44,60,76,92,108,124]},align:true}))
})
test('measured box removes its footprint and wall contact only once',()=>{
  const data=make(boxed)
  assert.equal(data.ceiling.net,20098-70*18)
  assert.equal(data.soffit[0].net,70*18)
  assert.equal(data.soffit.slice(1).reduce((sum,face)=>sum+face.net,0),(70*2+18)*14)
  assert.equal(data.walls[4].net,158*95-18*14)
  assert.equal(make({...boxed,buildUp:null}).soffit.length,0)
  assert.equal(make({...boxed,mode:'walls'}).groups.length,1)
  const low=make({mode:'tile',plane:'dropped',extend:false,level:81})
  assert.equal(low.walls[2].net,15*81)
  assert.ok(low.run.alerts.some(message=>message.includes('interference')))
  assert.equal(low.groups.filter(batch=>batch.tile).length,1)
  verify(low)
})
test('pack rounding, openings and finish changes reconcile independently',()=>{
  const cut={face:'B',left:24,top:28,width:32,height:41,label:'Equipment'}
  for(const module of ['24x24','24x48']) for(const across of [true,false]) {
    const active=make({...boxed,access:[cut],mode:'tile',module,across,pack:8})
    verify(active)
    const [walls,tiles,box]=active.groups
    assert.equal(tiles.prefix,'T')
    assert.equal(tiles.count,tiles.parts)
    assert.equal(tiles.buy,Math.ceil((tiles.parts+Math.ceil(tiles.parts*.1))/8)*8)
    assert.equal(active.buy,walls.buy+box.buy)
    assert.equal(walls.faces[0].net,131*95-32*41)
    assert.equal(area(clip(walls.faces[0].shape,rect(32,41,24,28))),0)
    assert.ok(tiles.faces[0].pieces.some(part=>part.area<part.width*part.height))
  }
  assert.throws(()=>make({access:[cut,cut]}),/must fit/)
  assert.throws(()=>make({stock:'48x96',disabled:['48x96']}),/disabling/)
  const support=make({supports:{B:[32,64,96]},orientation:'Vertical'}).faces[0]
  assert.deepEqual(support.pieces.map(part=>part.left),[0,32,64,96])
  assert.equal(support.unsupported,false)
  assert.equal(make({supports:{B:[64]},orientation:'Vertical'}).faces[0].unsupported,true)
})
test('framing excludes existing walls and reconciles lengths, plates, kerf and spare sticks',()=>{
  const data=make({})
  assert.ok(data.wood.cuts.every(cut=>!['D','F'].includes(cut.face)))
  const all=make({existing:[],blocking:12.5,woodExtra:0}).wood
  assert.equal(all.cuts.filter(cut=>cut.role==='King stud').length,2)
  assert.equal(all.cuts.filter(cut=>cut.role==='Jack stud').length,2)
  assert.equal(all.cuts.filter(cut=>cut.role==='Header').length,2)
  assert.equal(all.cuts.filter(cut=>cut.role==='Bottom plate').reduce((sum,cut)=>sum+cut.length,0),558-35)
  close(all.stock.flatMap(batch=>batch.cuts).reduce((sum,cut)=>sum+cut.length,0),all.feet*12)
  for(const batch of all.stock) {
    assert.equal(batch.buy,batch.boards.length)
    for(const board of batch.boards) {
      assert.ok(board.left>=-1e-6)
      close(board.cuts.reduce((sum,cut)=>sum+cut.length,0)+(board.cuts.length-1)*initial.kerf+board.left,batch.length)
    }
  }
  assert.equal(make({existing:['B','R','D','F','L']}).wood.buy,0)
})

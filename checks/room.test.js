import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {area,bounds,clip,exclude,initial,readInches,rect,room,upgrade} from '../room.js'
import {formats,group} from '../layout.js'
import {plan,scanBox} from '../surfaces.js'
import survey from '../survey/survey.json' with {type:'json'}
import {boardCuts,oak} from '../floor.js'
import {sticks} from '../wood.js'

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,`${actual} differs from ${expected}`)
const make=changes=>plan({...initial,...changes})
const boxed={mode:'drywall',plane:'boxed',runX:0,runY:120,runLength:70,runWidth:18,buildUp:1.5}

test('field geometry and working dimensions remain distinct',()=>{
  const {model,groups}=make({})
  assert.deepEqual(model.points,[[0,0],[131,0],[131,128],[91,158],[0,158]])
  assert.deepEqual(model.checks.map(item=>+item.actual.toFixed(2)),[50,6,9,205.24,134.39,162.98,181.01])
  assert.equal(model.perimeter,558)
  assert.equal(model.floor,20098)
  assert.equal(model.perimeter*initial.height,52870.5)
  assert.equal(area([model.opening]),2887.5)
  assert.equal(groups[0].coverage,49983)
  assert.equal(room({...initial,anchor:'right',offset:9.5}).jamb,9.5)
  assert.equal(readInches('9 1/2'),9.5)
  assert.equal(readInches('3/4'),.75)
  assert.throws(()=>readInches('12/0'))
  assert.throws(()=>make({door:47}),/exceed/)
})

test('Cody Falls Oak follows the door and covers the inset floor once',()=>{
  assert.deepEqual([oak.name,oak.width,oak.length,oak.perBox,oak.boxArea],['Cody Falls Oak',7.13,46.5,8,18.39])
  for(const rightAngle of [90,88,92]) {
    const {floor,model}=make({rightAngle,flooring:false,plankWidth:6,plankLength:48,floorAcross:true})
    const {face}=floor
    const [right,front]=model.points.slice(2,4)
    close(floor.angle,Math.atan2(front[1]-right[1],right[0]-front[0])*180/Math.PI)
    close(face.gross,model.floor)
    for(const {start,end,width} of model.walls) {
      const gaps=face.shape[0][0].map(([horiz,vert])=>((end[0]-start[0])*(vert-start[1])-(end[1]-start[1])*(horiz-start[0]))/width)
      close(Math.min(...gaps),.375)
    }
    inside(face.shape,face.pieces.map(part=>part.poly))
    for(const piece of face.pieces) {
      assert.ok(piece.area>0 && piece.width<=46.5+1e-6 && piece.height<=7.13+1e-6)
      close(area([piece.cut]),piece.area)
      for(const [index,[run,depth]] of piece.cut[0].entries()) {
        const point=piece.poly[0][index]
        close(point[0],front[0]+((right[0]-front[0])*(piece.left+run)+(right[1]-front[1])*(piece.top+depth))/model.diagonal)
        close(point[1],front[1]+((right[1]-front[1])*(piece.left+run)-(right[0]-front[0])*(piece.top+depth))/model.diagonal)
      }
    }
  }
})

test('the original room has a continuous threshold and staggered rows',()=>{
  const {floor}=make({}),{pieces}=floor.face
  close(floor.angle,36.86989765)
  assert.equal(floor.rows,26)
  assert.equal(floor.checkCuts,false)
  close(pieces[0].height,4)
  close(pieces[0].width,46.5)
  assert.ok(pieces[0].left+pieces[0].width>initial.door+initial.offset)
  assert.ok(pieces.find(piece=>piece.row===2).width<=oak.length/2)
  assert.ok(pieces.every(piece=>piece.width>=8-1e-6))
  let prior=[]
  for(let row=1;row<=floor.rows;row++) {
    const joints=pieces.filter(piece=>piece.row===row).slice(1).map(piece=>piece.left)
    assert.ok(joints.every(joint=>prior.every(other=>Math.abs(joint-other)>=8-1e-6)))
    prior=joints
  }
  assert.deepEqual(make({}).floor.face.pieces,pieces)
})

test('costs follow live stock and exclude legacy floor prices',()=>{
  const prices={'floor:box':42.99,'floor:area':2.5,'floor:plank':3,'board:48x96':12.5,'wood:2×4:96':4,'wood:2×4 treated:96':6}
  const setup={prices,boxArea:16,planksPerBox:8}
  const {budget}=make(setup)
  assert.equal(budget.total,383)
  assert.ok(budget.lines.every(line=>!line.key.startsWith('floor')))
  assert.equal(budget.missing,0)
  assert.equal(make({...setup,stock:'48x120'}).budget.missing,1)
  assert.equal(make({...setup,mode:'tile'}).budget.missing,1)
  assert.equal(make({...setup,mode:'drywall'}).budget.total,470.50)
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
  assert.equal(data.soffit.slice(1).reduce((sum,face)=>sum+face.net,0),(70*2+18)*(94.75-(83.5625-1.5)))
  assert.equal(data.walls[4].net,158*94.75-18*(94.75-(83.5625-1.5)))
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
    assert.equal(walls.faces[0].net,131*94.75-32*41)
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

const turn=ring=>Math.sign(ring.reduce((sum,[x,y],index)=>{const [right,down]=ring[(index+1)%ring.length];return sum+x*down-right*y},0))

test('plank diagrams cut a full board into the installed piece',()=>{
  for(const change of [{},{rightAngle:88},{rightAngle:92}]) {
    const {pieces}=make(change).floor.face
    for(const piece of pieces) {
      const {ring}=piece.board,box=bounds(ring)
      assert.ok(box.left>-1e-6&&box.top>-1e-6&&box.left+box.width<oak.length+1e-6&&box.top+box.height<oak.width+1e-6,piece.id)
      const middle=[0,1].map(axis=>ring.reduce((sum,point)=>sum+point[axis],0)/ring.length)
      // Saw the whole board along each marked line and keep the side holding the piece.
      const kept=boardCuts(piece).reduce((left,{marks:[{point:[x,y]},{point:[right,down]}]})=>{
        const side=([across,up])=>(right-x)*(up-y)-(down-y)*(across-x),sign=Math.sign(side(middle))
        return left.flatMap((start,index)=>{
          const stop=left[(index+1)%left.length],[first,second]=[side(start)*sign,side(stop)*sign]
          return [...first>=0?[start]:[],...first*second<0?[start.map((value,axis)=>value+(stop[axis]-value)*first/(first-second))]:[]]
        })
      },[[0,0],[oak.length,0],[oak.length,oak.width],[0,oak.width]])
      assert.ok(Math.abs(area([[kept]])-piece.area)<.15,`${piece.id}: ${area([[kept]])} differs from ${piece.area}`)
      // The board is drawn door side down, so its y axis runs opposite to the plan's.
      assert.equal(turn(ring.map(([x,y])=>[x,-y])),turn(piece.poly[0]),piece.id)
    }
  }
  const cut=boardCuts(make({}).floor.face.pieces.find(piece=>piece.id==='V11'))[0]
  assert.deepEqual(cut.marks.map(({side,from,distance})=>[side,from,+distance.toFixed(2)]),[['top','right',26],['bottom','right',16.49]])
  close(cut.angle,36.86989765)
})

test('framing diagrams include every cut once',()=>{
  const {wood}=make({})
  for(const batch of wood.stock) {
    const shown=sticks(batch).reduce((sum,group)=>sum+group.boards.length*group.cuts.length,0)
    assert.equal(shown,batch.cuts.length)
  }
})

test('blur sizes are literal, because iOS Lockdown Mode ignores variables in them',async()=>{
  assert.doesNotMatch(await readFile(new URL('../style.css',import.meta.url),'utf8'),/backdrop-filter:[^;}\n]*var\(/)
})

test('beam, duct and pipes use taped heights and stay out of the counts until placed',()=>{
  const {run,soffit,groups}=make({mode:'drywall',plane:'boxed'})
  assert.deepEqual(run.above.map(item=>[item.id,item.bottom]),[['beam',83.5625],['duct',85.25],['pipe',91.5]])
  assert.equal(run.bottom,83.5625)
  assert.equal(run.doorGap,2.5625)
  assert.equal(run.measured,false)
  assert.equal(soffit.length,0)
  assert.equal(groups.length,2)
  for(const item of run.above) assert.ok(area(item.poly)>0,item.id)
  const near=value=>Math.round(value*10)/10
  const beam=bounds(run.above[0].poly[0][0]),ductwork=bounds(run.above[1].poly[0][0])
  assert.deepEqual([near(beam.top),near(beam.top+beam.height)],[123.3,128.5])
  // The duct bends toward the back wall by the door.
  assert.deepEqual([near(ductwork.top),near(ductwork.top+ductwork.height)],[101.5,122])
  assert.equal(make({buildUp:2}).run.doorGap,.5625)
  assert.ok(make({buildUp:3}).run.alerts.some(message=>message.includes('interference')))
})

test('the scan can size a box that clears the beam, duct and pipes',()=>{
  const {run,soffit}=make({mode:'drywall',plane:'boxed',buildUp:1.5,...scanBox(initial)})
  assert.equal(run.boxed,true)
  assert.ok(soffit.length>1)
  for(const item of run.above) assert.ok(area(exclude(item.poly,run.footprint))<1e-6,item.id)
})

test('the survey and the starting plan agree',()=>{
  const {room:{walls,door,corners},heights,frontStuds}=survey
  const {back,right,front,left,head,leaf,height,beam,underside,undersideDoor,pipe,supports}=initial
  assert.deepEqual([back,right,front,left,head,leaf],[walls.back,walls.right,walls.front,walls.left,door.head,door.leafTop])
  assert.deepEqual([height,beam,underside,undersideDoor,pipe],[heights.joists,heights.beam,heights.ductFarFromDoor,heights.ductNearDoor,heights.lowestPipe])
  assert.deepEqual(supports.F,frontStuds.fromFrontJoint)
  assert.deepEqual(make({}).model.points,corners)
})

test('front wall seams land on its taped studs',()=>{
  const {faces,wood}=make({})
  const front=faces.find(face=>face.id==='F')
  assert.equal(front.unsupported,false)
  assert.deepEqual(front.pieces.map(piece=>[piece.left,piece.width]).sort((first,second)=>first[0]-second[0]),[[0,43],[43,48]])
  assert.deepEqual(wood.frames.F.members.filter(part=>part.role==='Stud').map(part=>part.left+.75).sort((first,second)=>first-second),[...initial.supports.F,90.25])
  assert.ok(!wood.cuts.some(cut=>cut.face==='F'))
})

test('older plans pick up the new heights but keep changed values',()=>{
  const old={height:95,underside:82.5,beam:null,drop:11.5,back:132,supports:{B:[16]}}
  const {height,underside,...kept}=upgrade(old)
  assert.equal(height??underside,undefined)
  assert.deepEqual([kept.back,kept.supports.B,kept.supports.F],[132,[16],initial.supports.F])
  assert.equal(upgrade({...old,height:96}).height,96)
  const current={...initial,height:95}
  assert.equal(upgrade(current),current)
})

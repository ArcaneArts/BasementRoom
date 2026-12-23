import {codes,epsilon,inch,names} from './room.js'

const thickness=1.5
const depth={'2×4':3.5,'2×6':5.5,'2×8':7.25,'2×10':9.25,'2×12':11.25}

export function framing(config,model) {
  const {lumber,stick,kerf,spacing,headerType,headerPlies,topPlates}=config
  const frames={},cuts=[],warnings=[]
  const plateTop=config.height-thickness*topPlates
  if(plateTop<=thickness) throw Error('Allow room for the top and bottom plates.')
  for(const wall of model.walls) {
    const {width,id}=wall,existing=config.existing.includes(id)
    const isDoor=id==='D',start=model.jamb,end=start+config.door
    const frame={existing,door:start,members:[],centers:[],cuts:[]}
    frames[id]=frame
    function member(role,left,top,wide,tall,horizontal=false,type=lumber,quantity=1) {
      if(Math.min(wide,tall)<=epsilon) return
      frame.members.push({role,left,top,width:wide,height:tall})
      for(let index=0;index<quantity;index++) {
        const cut={face:id,role,type,length:horizontal?wide:tall}
        frame.cuts.push(cut)
        if(!existing) cuts.push(cut)
      }
    }
    for(let row=0;row<topPlates;row++) member('Top plate',0,plateTop+row*thickness,width,thickness,true)
    const sole=config.treated?`${lumber} treated`:lumber
    member('Bottom plate',0,0,isDoor?start:width,thickness,true,sole)
    if(isDoor) member('Bottom plate',end,0,width-end,thickness,true,sole)
    const headerTop=config.head+depth[headerType]
    if(isDoor) {
      if(headerTop>plateTop+epsilon||Math.min(start,width-end)<3-epsilon) warnings.push('Door returns or headroom cannot fit the assumed framing. Verify jamb and header sizing.')
      for(const side of [start-3,end+1.5]) member('King stud',side,thickness,thickness,plateTop-thickness)
      for(const side of [start-thickness,end]) member('Jack stud',side,thickness,thickness,config.head-thickness)
      member('Header',start-thickness,config.head,config.door+3,depth[headerType],true,headerType,headerPlies)
    }
    const known=existing&&config.supports[id]?.length>0
    const centers=known?[...config.supports[id],width-.75]:[.75,width-.75]
    for(let center=spacing;!known&&center<width-.75-epsilon;center+=spacing) centers.push(center)
    for(const center of centers) {
      if(frame.members.some(part=>part.width===thickness && Math.abs(part.left+.75-center)<thickness-epsilon)) continue
      const over=isDoor && center>start-.75 && center<end+.75
      const base=over?headerTop:thickness
      member(over?'Cripple':'Stud',center-.75,base,thickness,plateTop-base)
    }
    frame.centers=frame.members.filter(part=>['Stud','King stud','Jack stud'].includes(part.role)).map(part=>part.left+.75).filter(center=>center>1&&center<width-1).sort((first,second)=>first-second)
    frame.feet=frame.cuts.reduce((sum,cut)=>sum+cut.length/12,0)
  }
  if(config.blocking>0) cuts.push({face:'Extra',role:'Blocking allowance',type:lumber,length:config.blocking*12})
  const stock=[]
  for(const cut of cuts) {
    const canSplice=['Top plate','Bottom plate','Blocking allowance'].includes(cut.role)
    const length=canSplice?stick:[96,108,120,144,168,192].find(length=>length>=Math.max(cut.length-epsilon,stick))??cut.length
    if(!canSplice && length>stick) warnings.push(`${cut.face} ${cut.role.toLowerCase()} needs ${inch(length)} stock. Do not splice a stud or header.`)
    let batch=stock.find(batch=>batch.type===cut.type && batch.length===length)
    if(!batch) {
      batch={type:cut.type,length,cuts:[],boards:[]}
      stock.push(batch)
    }
    let remaining=cut.length
    while(remaining>epsilon) {
      let part=Math.min(length,remaining)
      if(canSplice && remaining>length && cut.role!=='Blocking allowance') {
        const seam=frames[cut.face].centers.filter(position=>position>cut.length-remaining+epsilon && position<=cut.length-remaining+length+epsilon).at(-1)
        if(seam) part=seam-(cut.length-remaining)
        else warnings.push(`Confirm plate joints over supports on ${cut.face}.`)
      }
      batch.cuts.push({...cut,length:part})
      remaining-=part
    }
  }
  for(const batch of stock) {
    batch.cuts.sort((first,second)=>second.length-first.length)
    for(const cut of batch.cuts) {
      let board=batch.boards.filter(board=>board.left+epsilon>=cut.length+kerf).sort((first,second)=>first.left-second.left)[0]
      if(!board) {
        board={left:batch.length,cuts:[]}
        batch.boards.push(board)
      } else board.left-=kerf
      board.left-=cut.length
      board.cuts.push(cut)
    }
    batch.extra=Math.ceil(batch.boards.length*config.woodExtra/100-epsilon)
    batch.buy=batch.boards.length+batch.extra
  }
  return {frames,stock,cuts,warnings:[...new Set(warnings)],feet:cuts.reduce((sum,cut)=>sum+cut.length/12,0),buy:stock.reduce((sum,batch)=>sum+batch.buy,0)}
}
// Sticks with the same cuts in the same order, so they can be cut as a batch.
export function sticks(batch,face,role) {
  const groups=new Map()
  for(const board of batch.boards) {
    if(face&&!board.cuts.some(cut=>cut.face===face&&(!role||cut.role===role))) continue
    const key=board.cuts.map(cut=>`${board.cuts.length>1?cut.face:''}${cut.role}${cut.length.toFixed(3)}`).join('+')
    if(!groups.has(key)) groups.set(key,{key,cuts:board.cuts,boards:[]})
    groups.get(key).boards.push(board)
  }
  return [...groups.values()]
}
export function plateNote(batches,face) {
  const pieces=batches.flatMap(batch=>batch.cuts).filter(cut=>cut.face===face&&cut.role==='Top plate')
  return new Set(pieces.map(cut=>inch(cut.length))).size>1?'Start the second top plate from the other end, so its joint does not sit over the first one.':''
}
export const woodLabel=batch=>`${batch.buy} × ${batch.type} · ${inch(batch.length)} stock`
export const wallName=id=>names[codes.indexOf(id)]??id

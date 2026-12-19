import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {serve} from '../serve.js'

const server=process.env.QA_URL?null:serve(0)
if(server) await once(server,'listening')
const url=process.env.QA_URL??`http://127.0.0.1:${server.address().port}/BasementRoom/`
const directory=process.env.QA_URL?'artifacts/live':'artifacts'
await mkdir(directory,{recursive:true})
const sizes=[[1280,800],[390,844],[320,568],[430,932],[740,360],[844,390]]
const button=(scope,name)=>scope.getByRole('button',{name,exact:true})
const field=(scope,name)=>scope.getByRole('textbox',{name,exact:true})
const setting=(scope,name)=>scope.getByRole('combobox',{name,exact:true})
const text=(locator,value)=>locator.filter({hasText:value}).waitFor({state:'visible'})
const shot=async (page,name)=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:`${directory}/${name}.png`,animations:'disabled'})
}

async function fits(page,where) {
  const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.app,header,nav,.stageHead,.insScroll,.scroll,.compare,.stats,.shopTabs,.buy,.modalBody')]
    .filter(item=>item.clientWidth&&item.scrollWidth>item.clientWidth+2)
    .map(item=>[item.className||item.localName,item.scrollWidth,item.clientWidth]))
  assert.deepEqual(overflow,[],`${where}: ${JSON.stringify(overflow)}`)
}

async function offline(page) {
  const context=page.context()
  await page.waitForFunction(()=>!!navigator.serviceWorker?.controller,null,{timeout:15000})
  await context.setOffline(true)
  await page.close()
  const reopened=await context.newPage()
  const response=await reopened.goto(url)
  assert.equal(await reopened.evaluate(()=>navigator.onLine),false)
  assert.ok(response.ok())
  await text(reopened.locator('.stats'),'132 1/2″')
  await button(reopened.locator('nav'),'Shopping').tap()
  await text(reopened.locator('.buy'),'10 drywall sheets')
  await text(reopened.locator('.buy'),'4′ × 10′')
  await shot(reopened,`offline-${context.browser().browserType().name()}`)
  await context.setOffline(false)
}

async function transfer(browser,download) {
  const saved=await readFile(await download.path(),'utf8')
  const config=JSON.parse(saved)
  assert.equal(config.back,132.5)
  assert.equal(config.stock,'48x120')
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true})
  const page=await context.newPage()
  page.setDefaultTimeout(6500)
  await page.goto(url)
  await text(page.locator('.stats'),'131″')
  await button(page,'Export').tap()
  await page.locator('input[type=file]').setInputFiles({name:'room.json',mimeType:'application/json',buffer:Buffer.from(saved)})
  await text(page.locator('dialog'),'10 sheets')
  await button(page,'Import').tap()
  await page.reload()
  await text(page.locator('.stats'),'132 1/2″')
  await button(page,'Export').tap()
  await button(page,'Reset to original measurements').tap()
  await button(page,'Reset').tap()
  await text(page.locator('.stats'),'131″')
  await page.goto(`${url}#plan=${encodeURIComponent(saved)}`)
  await button(page,'Import').tap()
  await text(page.locator('.stats'),'132 1/2″')
  await context.close()
}

async function touchGestures(page) {
  const connection=await page.context().newCDPSession(page)
  const gesture=(type,...points)=>connection.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  const compass=page.locator('.compass g')
  const heading=await compass.getAttribute('transform')
  await gesture('touchStart',[110,290])
  await gesture('touchMove',[148,300])
  await gesture('touchMove',[200,307])
  await gesture('touchEnd')
  assert.notEqual(await compass.getAttribute('transform'),heading)
  await text(page.locator('.eyebrow'),'Selected surface')
  await gesture('touchStart',[140,300],[230,300])
  await gesture('touchMove',[120,300],[250,300])
  await gesture('touchMove',[100,300],[270,300])
  await gesture('touchEnd')
  await page.waitForFunction(()=>parseInt(document.querySelector('.zoom').textContent)>130)
  await button(page,'Reset view').tap()
  await connection.detach()
}

async function fallback(browser) {
  const context=await browser.newContext({viewport:{width:375,height:667},hasTouch:true})
  await context.addInitScript(()=>{window.ResizeObserver=class{constructor(){throw Error('Scene unavailable')}}})
  const page=await context.newPage()
  page.setDefaultTimeout(9500)
  await page.goto(url)
  await button(page,'Open drawings').tap()
  await text(page.locator('.flat'),'131″')
  await button(page.locator('nav'),'Shopping').tap()
  await text(page.locator('.buy'),'14 drywall sheets')
  console.log('OK drawings and shopping after forced renderer failure')
  await context.close()
}

async function checkOpening(page,name) {
  await page.locator('#equipment summary').tap()
  for(const [label,value] of [['Opening name','Service hatch'],['left','12'],['top','30'],['width','24'],['height','32']]) {
    await field(page,label).fill(value)
  }
  await button(page,'Add opening').tap()
  await button(page.locator('nav'),'Drawings').tap()
  await setting(page,'Drawing surface').selectOption('B')
  await text(page.locator('.stats'),'81.1 ft²')
  const label=await page.locator('.flat .panel text').first().boundingBox()
  const cut=await page.locator('.flat .ghost').boundingBox()
  assert.ok(label.y+label.height<=cut.y || label.y>=cut.y+cut.height)
  await shot(page,`${name}-opening`)
  await button(page.locator('nav'),'Measurements').tap()
  await page.locator('#equipment summary').tap()
  await button(page,'Remove opening').tap()
  await page.locator('.scroll').evaluate(element=>element.scrollTo(0,0))
}

async function exercise(browser,width,height) {
  const engine=browser.browserType().name(),name=`${engine}-${width}`
  const phone=width<1000,portrait=height>width
  const context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce',colorScheme:'light'})
  const errors=[]
  context.on('page',target=>target.on('pageerror',error=>errors.push(error.message)))
  const page=await context.newPage()
  page.setDefaultTimeout(6500)
  const press=async locator=>phone?locator.tap():locator.click()
  const nav=tab=>press(button(page.locator('nav'),tab))
  const stage=page.locator('.stageHead'),inspector=page.locator('.inspector')
  const choose=id=>setting(page,'Choose surface').selectOption(id)
  const expand=async()=>{if(portrait&&await button(page,'Expand details').isVisible())await press(button(page,'Expand details'))}
  const close=async()=>{if(portrait&&await button(page,'Collapse details').isVisible())await press(button(page,'Close details'))}
  try {
    await page.goto(url,{timeout:22000})
    await page.locator('.scene .modelPart').first().waitFor()
    await fits(page,`${name} model`)
    await text(page.locator('.stats'),'86.4 ft²')
    await shot(page,name)
    if(width===390&&engine==='chromium') await touchGestures(page)
    if(!phone&&engine==='chromium') {
      await page.pdf({path:`${directory}/BasementRoom.pdf`,format:'Letter',printBackground:true})
    }
    const panel=page.locator('.modelPart[aria-label="Back wall, B01"]')
    const before=await panel.locator('path').getAttribute('d')
    const point=await panel.boundingBox()
    await page.mouse.move(point.x+point.width/2,point.y+point.height/2)
    await page.mouse.down()
    await page.mouse.move(point.x+point.width/2+45,point.y+point.height/2+10,{steps:6})
    await page.mouse.up()
    assert.notEqual(await panel.locator('path').getAttribute('d'),before)
    await text(inspector.locator('.eyebrow'),'Selected surface')
    await press(button(page,'Zoom in'))
    await text(page.locator('.zoom'),'122%')
    await press(button(page,'Reset view'))
    await press(panel)
    await text(inspector.locator('.eyebrow'),'Panel B01')
    await close()
    await choose('D')
    await text(page.locator('.stats'),'50″')
    await setting(page,'Model view').selectOption({label:'Isolate'})
    await press(page.locator('.modelPart[aria-label="Door wall, D01"]'))
    await text(inspector.locator('.stats'),'9″')
    await text(inspector.locator('.eyebrow'),'Panel D01')
    await press(button(inspector,'Drawing'))
    await fits(page,`${name} elevation`)
    await text(page.locator('.flat .chosen'),'D01')
    await shot(page,`${name}-door`)
    await press(button(stage,'Stock'))
    await text(page.locator('.flat .chosen'),'D01')
    assert.equal(await setting(page,'Source sheet').inputValue(),'S10')
    await expand()
    await press(button(inspector,'3D view'))
    await text(inspector.locator('.eyebrow'),'Panel D01')
    await nav('Measurements')
    await fits(page,`${name} measurements`)
    if(width===430) await checkOpening(page,name)
    if(width===390) {
      await press(button(page,'Areas by plane'))
      await text(page.locator('.areaList'),'139.6 ft²')
      await shot(page,`${name}-areas`)
      await page.locator('.scroll').evaluate(element=>element.scrollTo(0,0))
      await press(button(page,'What to remeasure'))
      await press(page.locator('.checkRow').filter({hasText:'Beam & duct'}))
      await text(page.locator('.measured .sticky'),'Provisional')
      await page.locator('.scroll').evaluate(element=>element.scrollTo(0,0))
    }
    const back=field(page,'Back wall')
    await back.fill('89')
    await back.press('Enter')
    await text(page.locator('.field [role=alert]'),'Not applied')
    await text(page.locator('.measured .sticky'),'558″')
    await back.fill('132 1/2')
    await back.press('Enter')
    await text(page.locator('.measured .sticky'),'132 1/2″')
    await nav('Shopping')
    await text(page.locator('.buy'),'14 drywall sheets')
    await fits(page,`${name} shopping`)
    if(width===390) await shot(page,`${name}-buy`)
    await press(button(page,'Choose 48x120'))
    await text(page.locator('.buy'),'10 drywall sheets')
    await nav('Drawings')
    await text(page.locator('.flat'),'132 1/2″')
    assert.equal(await page.locator('.flat .panel').count(),4)
    assert.match(await page.locator('.report section').first().textContent(),/10 sheets/)
    await page.reload()
    await text(page.locator('.stats'),'132 1/2″')
    await text(page.locator('.scene'),'132 1/2″')
    if(width===390) {
      await press(button(page,'Export'))
      await text(page.locator('dialog'),'App cached for offline use')
      await fits(page,`${name} export`)
      const next=page.waitForEvent('download')
      await press(button(page,'Save plan file'))
      await transfer(browser,await next)
      await press(page.locator('dialog [title=Close]'))
      await offline(page)
    } else {
      await nav('Shopping')
      const shop=page.locator('.shopTabs')
      await press(button(shop,'Ceiling'))
      await press(button(page,'Tiles'))
      await text(page.locator('.buy'),'Ceiling tiles')
      await press(page.locator('.tileChoice').first())
      await text(page.locator('.buy'),'2′ × 2′')
      await press(button(page.locator('.formPage>.segments'),'Drywall'))
      await text(page.locator('.buy'),'Ceiling drywall')
      assert.doesNotMatch(await page.locator('.buy').innerText(),/tiles/)
      await press(button(page,'Walls only'))
      assert.doesNotMatch(await page.locator('.buy').innerText(),/Ceiling (tiles|drywall)/)
      await press(button(shop,'Framing'))
      await press(page.locator('.toggle').filter({hasText:'Frame door wall'}))
      await text(page.locator('.buy'),'2×6')
      await fits(page,`${name} framing`)
      await nav('Model')
      await press(page.locator('[title="Theme: System"]'))
      await press(page.locator('[title="Theme: Light"]'))
      await setting(page,'Model view').selectOption({label:'Framing'})
      await shot(page,`${name}-framing`)
      await setting(page,'Model view').selectOption({label:'Ceiling'})
      await fits(page,`${name} ceiling`)
    }
    assert.deepEqual(errors,[])
    console.log(`OK ${name}×${height}${width===390?' · file, link, offline reopen':''}`)
  } catch(error) {
    if(!page.isClosed()) await shot(page,`${name}-failure`)
    console.error(name,errors)
    throw error
  } finally {await context.close()}
}

try {
  for(const engine of process.argv.includes('--chromium')?[chromium]:[chromium,webkit]) {
    const browser=await engine.launch()
    try {
      console.log(engine.name(),browser.version(),url)
      for(const [width,height] of sizes) await exercise(browser,width,height)
      await fallback(browser)
    } finally {await browser.close()}
  }
} finally {server?.close()}

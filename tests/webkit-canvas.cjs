'use strict'
// On Windows a new WebKit context can lack its canvas backing store.
// Inspect only the engine's untouched initial page. No application URL,
// script, interaction, or assertion runs inside the retry loop.
const assert=require('node:assert/strict')

async function blankCanvasPage(browser,options,diagnostic=console.warn){
 if(process.platform!=='win32'||browser.browserType().name()!=='webkit')return browser.newPage(options)
 const attempts=3
 let failed
 for(let i=1;i<=attempts;i++){
  const ctx=await browser.newContext(options)
  const page=await ctx.newPage()
  assert.equal(page.url(),'about:blank')
  const fault=await page.evaluate(()=>{
   const c=document.createElement('canvas')
   c.width=c.height=1
   try{
    const g=c.getContext('2d',{willReadFrequently:true})
    g.fillStyle='#00ff00';g.fillRect(0,0,1,1)
    let pixel
    try{pixel=g.getImageData(0,0,1,1).data.join(',')}
    catch(error){
     if(error.name!=='InvalidStateError')throw error
     if(c.toDataURL('image/png')==='data:,')return 'InvalidStateError and empty PNG'
     throw error
    }
    const png=c.toDataURL('image/png')
    if(pixel!=='0,255,0,255'&&png==='data:,')return 'invalid pixel and empty PNG'
    if(pixel!=='0,255,0,255'||!png.startsWith('data:image/png;base64,iVBORw0KGgo'))
     throw Error('Unexpected about:blank canvas readback: '+pixel+' (PNG length '+png.length+')')
    return ''
   }finally{c.width=c.height=0}
  })
  // Keep the failed context alive until a replacement has initialized.
  // Closing the only WebKit context may also tear down its graphics process.
  if(failed)await failed.close()
  if(!fault)return page
  failed=ctx
  diagnostic('Windows WebKit 1x1 canvas probe on about:blank failed ('+i+'/'+attempts+'): '+fault)
 }
 await failed.close()
 assert.fail('Windows WebKit failed the 1x1 blank canvas probe in all '+attempts+' fresh contexts')
}

module.exports={blankCanvasPage}

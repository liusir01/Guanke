'use strict'
importScripts('core.js','importer.js','sheet.js')
onmessage=e=>{try{postMessage(KImport.workbook(e.data,XLSX))}catch(err){postMessage({error:err.message})}}

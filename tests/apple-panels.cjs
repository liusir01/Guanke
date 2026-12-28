'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const path=require('node:path')
const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
function section(start,end) {
  const i=swift.indexOf(start),j=swift.indexOf(end,i+1)
  assert.ok(i>=0&&j>i,start)
  return swift.slice(i,j)
}
const form=section('private struct FormPanel:', 'private struct PairedInputs:')
const sizing=section('private struct PanelHeight:', 'private struct FormPanel:')
test('The scroll body and pinned actions drive sheet sizing on resize and text reflow',()=>{
  const host=section('private struct Home:', 'private struct WidgetGuide:')
  assert.match(host,/onChange\(of:proxy\.size\)[\s\S]*WidgetGuide\(window:\$windowSize\)[\s\S]*FormPanel\(window:\$windowSize\)/)
  assert.match(sizing,/onChange\(of:proxy\.size\.height\)[\s\S]*ceil\(height\)/)
  assert.match(sizing,/window\.height-24[\s\S]*min\(available,max\(130,wanted\)\)/)
  assert.match(sizing,/if #available\(iOS 18\.0, \*\)[\s\S]*idealHeight:height[\s\S]*\.presentationSizing\(\.fitted\)[\s\S]*\.presentationDetents\([^\n]*\.height\(height\)[^\n]*\.large/)
  assert.match(form,/ScrollView \{[\s\S]*ListRows\([\s\S]*if scrollActions[\s\S]*PanelHeight\(value:\$measured\)[\s\S]*\.safeAreaInset[\s\S]*if !scrollActions[\s\S]*PanelHeight\(value:\$footer\)/)
  assert.match(form,/let pinned=scrollActions \|\| panel.actions.isEmpty \? 0:footer/)
  assert.match(form,/PanelSizing\(window:window,measured:measured\+pinned\)[\s\S]*\.fullScreenCover\(item:paper\)/)
  assert.doesNotMatch(form+sizing,/UIScreen\.main|\.id\((height|measured|window)/)
  assert.doesNotMatch(section('private struct PaperEditor:', 'private struct StylePreview:'),/PanelSizing|presentationDetents|presentationSizing/)
})
test('Profile and About use the native brand and service groups with one back route',()=>{
  const profile=section('private struct ProfileContent {','private struct CenterColumns')
  const about=section('private struct AboutBrand:', 'private struct Note:')
  const layout=section('private struct PanelLayout', 'private struct PanelDestination')
  assert.match(profile,/profile-links[\s\S]*\["version","about"\].compactMap/)
  assert.match(about,/CampusAvatar\(account:Entry\(\)\)[\s\S]*row\["value"\][\s\S]*case "aboutBrand": AboutBrand\(row:row\)/)
  assert.match(about,/\["about-services","about-project"\].contains\(row\["rowKey"\]\)[\s\S]*CenterList\(group:row\)/)
  for (const key of ['aboutSite','aboutGitHub','aboutGitee','aboutFeedback','aboutLog','aboutHelp','centerPolicy','aboutCredits']) {
    assert.ok(swift.includes('case "'+key+'": return "'),key)
  }
  assert.match(layout,/if panel.flag\("back"\)[\s\S]*"partsBack","nativeBack"[\s\S]*redundant.insert\("noticeList"\)[\s\S]*!redundant.contains/)
  assert.match(form,/if data.flag\("back"\)[\s\S]*Button \{ app.back\(\) \}[\s\S]*if !data.flag\("back"\) && !panel.hasDismissButton/)
  assert.match(form,/\.accessibilityAction\(\.escape\) \{ app.back\(\) \}/)
})

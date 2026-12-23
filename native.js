// Set only inside the iOS app. ios/Planner.swift answers these calls.
const bridge=window.webkit?.messageHandlers?.boardplan

export const native=bridge?(action,text='',name)=>bridge.postMessage({action,text,...(name&&{name})}):null
export const site='https://arcanearts.github.io/BasementRoom/'
if(native) {
  document.documentElement.dataset.native=''
  document.querySelector('meta[name=viewport]').content+=', maximum-scale=1'
  // The app's PDF renderer sets the margins. Two sets of margins make WebKit miscount pages and drop the last ones.
  document.head.append(Object.assign(document.createElement('style'),{textContent:'@page{margin:0}'}))
}

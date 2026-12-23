import React,{useCallback,useEffect,useRef,useState} from 'react'
import {X} from 'lucide-react'
import {native} from './native.js'

export function Edge({bottom=false}) {
  return <span aria-hidden="true" className={`edge ${bottom?'bottom':'top'}`}><span/><span/><span/></span>
}

export function useEdges(ref) {
  return useCallback(node=>{
    if(!node)return
    if(ref)ref.current=node
    const tabs=node.querySelector('.shopTabs')
    function measure() {
      node.toggleAttribute('data-above',node.scrollTop>1)
      node.toggleAttribute('data-below',node.scrollHeight-node.clientHeight-node.scrollTop>1)
      if(tabs) {
        const distance=parseFloat(getComputedStyle(tabs).top)-tabs.parentElement.getBoundingClientRect().top
        tabs.toggleAttribute('data-pinned',distance>=-1)
        tabs.toggleAttribute('data-covered',distance>1)
        tabs.toggleAttribute('data-summary',distance>120)
      }
    }
    measure()
    node.addEventListener('scroll',measure,{passive:true})
    window.addEventListener('resize',measure)
    let observer
    try {
      observer=new ResizeObserver(measure)
      for(const target of [node,...node.children,...node.querySelectorAll('.workspace>*,.buy')])observer.observe(target)
    } catch {
      observer=new MutationObserver(measure)
      observer.observe(node,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open','class']})
    }
    return ()=>{
      observer.disconnect()
      node.removeEventListener('scroll',measure)
      window.removeEventListener('resize',measure)
      if(ref)ref.current=null
    }
  },[ref])
}

export function tick(confirmed=false) {
  if(native)return void native(confirmed?'confirm':'tick')
  if(matchMedia('(pointer:coarse)').matches)navigator.vibrate?.(confirmed?[8,45,12]:8)
}

export function useSwipeClose(close) {
  const start=useRef(null)
  function finish(event) {
    const panel=event.currentTarget
    panel.style.removeProperty('--pull')
    panel.removeAttribute('data-pulling')
    if(start.current?.distance>65&&event.type==='touchend') {
      event.preventDefault()
      close()
    }
    start.current=null
  }
  return {
    onTouchStart(event) {
      if(event.touches.length!==1||!matchMedia('(max-width:820px)').matches)return finish(event)
      start.current={top:event.touches[0].clientY,distance:0}
    },
    onTouchMove(event) {
      if(!start.current)return
      const panel=event.currentTarget
      const position=event.touches[0].clientY
      if(panel.querySelector('[data-sheet-scroll]').scrollTop>1)start.current.top=position
      start.current.distance=Math.max(0,position-start.current.top)
      panel.toggleAttribute('data-pulling',start.current.distance>0)
      panel.style.setProperty('--pull',`${start.current.distance}px`)
    },
    onTouchEnd:finish,onTouchCancel:finish
  }
}

function Notice({message,remove}) {
  const [leaving,leave]=useState(false)
  useEffect(()=>{
    const timeout=setTimeout(()=>leaving?remove():leave(true),leaving?180:5000)
    return ()=>clearTimeout(timeout)
  },[leaving,remove])
  return <div className="toast" data-leaving={leaving||undefined}><span role="status">{message}</span><button title="Dismiss" onClick={()=>leave(true)}><X/></button></div>
}

export function useNotices(initial) {
  const [messages,setMessages]=useState([])
  const notify=useCallback((message,kind=message)=>{
    const notice={message,kind,remove:()=>setMessages(previous=>previous.filter(item=>item!==notice))}
    setMessages(previous=>{
      if(!message&&!previous.some(item=>item.kind===kind))return previous
      const rest=previous.filter(item=>item.kind!==kind)
      return message?[...rest,notice].slice(-3):rest
    })
  },[])
  useEffect(()=>{if(initial)notify(initial)},[])
  return [notify,<div className="notices">{messages.map(notice=><Notice key={notice.message} {...notice}/>)}</div>]
}

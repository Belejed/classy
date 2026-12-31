import React, {useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check} from 'lucide-react';
import './classySelect.css';

// Keep the form control for native validation, labels, value updates and form events.
// Only the open menu is portalled, so scrolling dialogs cannot clip it.
export default function ClassySelect({className='',children,...props}) {
  const field=useRef(null);
  const panel=useRef(null);
  const id=useId();
  const [cursor,setCursor]=useState(null);
  const open=cursor!==null;
  const search=useRef({text:'',at:0});
  const options=open ? Array.from(field.current.options) : [];
  const close=()=>setCursor(null);

  function toggle(){
    const el=field.current;
    if (open) return close();
    if (el.matches(':disabled') || !el.options.length) return;
    el.focus({preventScroll:true});
    search.current.text='';
    const selected=el.selectedIndex;
    setCursor(selected>=0 && !el.options[selected].matches(':disabled')
      ? selected : Array.from(el.options).findIndex(o=>!o.matches(':disabled')));
  }

  function choose(index){
    const el=field.current;
    const option=el.options[index];
    if (!option || option.matches(':disabled') || el.matches(':disabled')) return;
    close();
    el.focus({preventScroll:true});
    if (el.selectedIndex===index) return;
    el.selectedIndex=index;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }

  function keyDown(e){
    if (e.key==='Tab') return close();
    if (e.ctrlKey || e.metaKey || e.isComposing) return;
    if (!open) {
      if (['Enter',' ','ArrowDown','ArrowUp','F4'].includes(e.key)) {
        e.preventDefault();
        toggle();
      }
      return;
    }
    if (e.key==='Escape') {
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    if (e.key==='Enter' || e.key===' ') {
      e.preventDefault();
      return choose(cursor);
    }
    const enabled=options.filter(o=>!o.matches(':disabled'));
    if (!enabled.length) return;
    const pos=enabled.findIndex(o=>o.index===cursor);
    const keys={Home:0,End:enabled.length-1,ArrowDown:pos+1,ArrowUp:pos-1,PageDown:pos+6,PageUp:pos-6};
    if (Object.hasOwn(keys,e.key)) {
      e.preventDefault();
      setCursor(enabled[Math.max(0,Math.min(keys[e.key],enabled.length-1))].index);
    } else if (e.key.length===1) {
      e.preventDefault();
      const now=Date.now();
      const text=(now-search.current.at<650 ? search.current.text : '')+e.key.toLowerCase();
      search.current={text,at:now};
      const match=enabled.find(o=>o.label.toLowerCase().startsWith(text));
      if (match) setCursor(match.index);
    }
  }

  useLayoutEffect(()=>{
    if (!open) return;
    const el=field.current;
    const anchor=el.closest('.semester-choice') || el;
    const menu=panel.current;
    function place(){
      const r=anchor.getBoundingClientRect();
      const view=window.visualViewport;
      const x=view?.offsetLeft || 0, y=view?.offsetTop || 0;
      const width=view?.width || document.documentElement.clientWidth;
      const height=view?.height || window.innerHeight;
      const above=r.top-y-18, below=y+height-r.bottom-18;
      if (r.bottom<y || r.top>y+height || el.matches(':disabled')) return close();
      const w=Math.min(width-24,Math.max(214,r.width));
      menu.style.width=w+'px';
      menu.style.left=Math.max(x+12,Math.min(r.left,x+width-w-12))+'px';
      const up=below<Math.min(320,menu.scrollHeight+2) && above>below;
      menu.style.maxHeight=Math.max(0,Math.min(320,up?above:below))+'px';
      menu.style.top=(up?r.top-menu.offsetHeight-6:r.bottom+6)+'px';
    }
    function outside(e){
      if (!menu.contains(e.target) && !anchor.contains(e.target)) close();
    }
    function scroll(e){if (!menu.contains(e.target)) place();}
    place();
    const observer=new ResizeObserver(place);
    observer.observe(anchor);
    observer.observe(menu);
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('scroll',scroll,true);
    window.addEventListener('resize',place);
    window.visualViewport?.addEventListener('resize',place);
    return ()=>{
      observer.disconnect();
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('scroll',scroll,true);
      window.removeEventListener('resize',place);
      window.visualViewport?.removeEventListener('resize',place);
    };
  },[open]);

  useLayoutEffect(()=>{
    const menu=panel.current;
    const row=menu?.querySelector('[data-current="true"]');
    if (!row) return;
    if (row.offsetTop<menu.scrollTop) menu.scrollTop=row.offsetTop-6;
    else if (row.offsetTop+row.offsetHeight>menu.scrollTop+menu.clientHeight)
      menu.scrollTop=row.offsetTop+row.offsetHeight-menu.clientHeight+6;
  },[cursor]);

  return <>
    <select {...props} ref={field} className={'cl-choice '+className}
      aria-expanded={open} aria-controls={open?id:undefined}
      aria-activedescendant={open && cursor>=0?id+'-'+cursor:undefined}
      onPointerDown={e=>{if(e.button===0)e.preventDefault();}}
      onMouseDown={e=>{if(e.button===0)e.preventDefault();}}
      onClick={e=>{e.preventDefault();toggle();}}
      onBlur={close} onKeyDown={keyDown}>{children}</select>
    {open && createPortal(
      <div ref={panel} id={id} role="listbox" aria-label={props['aria-label'] || 'Pilihan'}
        className="cl-options" onMouseDown={e=>e.preventDefault()}
        onClick={e=>{e.preventDefault();e.stopPropagation();}}>
        {options.map((o,i)=>{
          const parent=o.parentElement;
          const group=parent.tagName==='OPTGROUP' && parent.firstElementChild===o;
          return <React.Fragment key={i}>
            {group && <div className="cl-group">{parent.label}</div>}
            <div role="option" id={id+'-'+i} aria-selected={o.selected} aria-disabled={o.matches(':disabled')}
              data-current={cursor===i} onClick={()=>choose(i)}>
              <span>{o.label}</span>{o.selected && <Check size={17} aria-hidden="true"/>}
            </div>
          </React.Fragment>;
        })}
      </div>,document.body)}
  </>;
}

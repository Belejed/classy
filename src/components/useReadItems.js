import { useEffect, useState } from 'react';

function load(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key))); }
  catch { return new Set(); }
}

// The header and announcement list share read state, including across browser tabs.
export function useReadItems(key) {
  const [read,setRead]=useState(()=>load(key));
  useEffect(()=>{
    function sync(e) {
      if(e.key===key || e.key===null) setRead(load(key));
      if(e.detail?.key===key) setRead(e.detail.next);
    }
    window.addEventListener('storage',sync);
    window.addEventListener('classy-read',sync);
    return ()=>{
      window.removeEventListener('storage',sync);
      window.removeEventListener('classy-read',sync);
    };
  },[key]);
  function mark(ids) {
    if (!ids.length) return;
    const next=new Set([...read,...ids]);
    setRead(next);
    try { localStorage.setItem(key,JSON.stringify([...next])); } catch { /* session only */ }
    window.dispatchEvent(new CustomEvent('classy-read',{detail:{key,next}}));
  }
  return [read,mark];
}

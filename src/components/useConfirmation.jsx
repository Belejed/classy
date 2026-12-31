import React, { useEffect, useRef, useState } from 'react';
import ConfirmModal from './ConfirmModal';

export function useConfirmation() {
  const [prompt,setPrompt]=useState(null);
  const pending=useRef(null);
  useEffect(()=>()=>pending.current?.(false),[]);
  function ask(message,options={}) {
    if(pending.current) return Promise.resolve(false);
    return new Promise(resolve=>{
      pending.current=resolve;
      setPrompt({message,...options});
    });
  }
  function finish(choice) {
    const resolve=pending.current;
    pending.current=null;
    setPrompt(null);
    resolve?.(choice);
  }
  const dialog=prompt && <ConfirmModal isOpen {...prompt} onClose={()=>finish(false)} onConfirm={()=>finish(true)}/>;
  return [ask,dialog];
}

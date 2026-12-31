import { useEffect, useRef } from 'react';

// A router entry can target another item on the same tab. Consume each entry once.
export function useNotificationTarget(target, items, select) {
  const opened=useRef(null);
  useEffect(()=>{
    if (!target || opened.current===target) return;
    const item=items?.find(row=>row.id===target.id);
    if (!item) return;
    opened.current=target;
    select(item);
  },[target,items,select]);
}

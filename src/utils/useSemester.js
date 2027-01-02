import {semesterState} from './semesters.js';
import {useEffect,useState} from 'react';
import {dbService} from './db';

export function useSemester(classId,uid) {
  const [state,setState]=useState(null);
  const [attempt,setAttempt]=useState(0);
  const key=JSON.stringify([classId,uid,attempt]);
  useEffect(()=>{
    if (!classId || !uid) return;
    return dbService.semesters.subscribe(classId,info=>{
      setState(prev=>({...info,key,number:prev?.key===key && prev.active===info.active ? prev.number : info.active}));
    },()=>setState({key,failed:true}));
  },[key,classId,uid]);
  const current=state?.key===key ? state : {};
  return {...current,
    retry:()=>setAttempt(n=>n+1),
    select:number=>setState(prev=>({...prev,number})),
    activate:async (expected,target)=>{
      const update=await dbService.semesters.activate(classId,expected,target);
      setState(prev=>prev?.key===key ? {...semesterState(update),number:target,key} : prev);
    }
  };
}

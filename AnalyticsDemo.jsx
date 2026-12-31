import React from 'react'
import ClassAnalytics from './src/components/ClassAnalytics'
import {summarize} from './src/utils/analytics'
const members=['Nadia Putri','Raka Pratama','Ayu Lestari','Dimas Saputra','Fitri Ananda','Rizki Akbar','Nabila Sari'].map((name,i)=>({name,userId:String(i)}))
async function load({days}) {
 const now=Date.now(), entries=[]
 for(let i=0;i<days;i++){
 const day=new Date(now+7*3600000-i*86400000).toISOString().slice(0,10)
 members.forEach(({userId:uid},n)=>{
 const hours={},features={}
 let seconds=0,last=0
 for(const hour of [7,8,9,10,12,13,15,16,18,19,20,21]){
 const at=Date.parse(day+'T00:00:00+07:00')+hour*3600000+n*60000
 if(at>now || (i*17+hour*3+n*7)%11>7-n*.5)continue
 const key=['tasks','dashboard','files','schedule','tasks','announcements'][(i+n+hour)%6]
 const s=(8-n)*((hour+i*5+n)%7+1)*(hour>=18?18:9)*(1+i%3)
 hours[hour]={[key]:s}
 features[key]=(features[key]||0)+s
 seconds+=s
 last=at
 }
 if(seconds)entries.push({day,uid,hours,features,seconds,last,visits:1+(n*3+i)%5})
 })
 }
 return summarize(entries,members,days,now)
}
export default function Demo(){return <ClassAnalytics load={load}/>}

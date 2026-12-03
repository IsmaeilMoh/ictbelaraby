/* Guest data stays in local storage. Authenticated data is kept separately in memory. */
(function(root){
 'use strict';
 const keys={watchlist:'ict-value-6918',opportunities:'ict-saved-opportunities-v1',academy:'ict-academy-completed'};
 const limit={watchlist:15,opportunities:30,academy:30};
 const read=key=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}};
 function guest(collection){
  const stored=read(keys[collection]);
  return collection==='watchlist'?stored?.watch:stored;
 }
 function clean(collection,value){
  if(!Array.isArray(value))return null;
  const valid=collection==='watchlist'?item=>typeof item==='string'&&/^(?:(?:crypto|forex|metals|indices|stocks|energy):)?[A-Z0-9][A-Z0-9._-]{0,34}$/.test(item):
   collection==='academy'?item=>typeof item==='string'&&/^[a-z-]{1,40}$/.test(item):
   item=>item&&typeof item.id==='string'&&item.id.length<=400&&typeof item.source==='string'&&
    /^[A-Z0-9._-]{1,35}$/.test(item.symbol)&&['crypto','forex','metals','indices','stocks','energy'].includes(item.market)&&
    ['5','15','60','240'].includes(String(item.frame))&&['BUY','SELL'].includes(item.side)&&
    Number.isSafeInteger(item.detectedAt)&&[item.entry,item.stop,item.target].every(Number.isFinite);
  return value.filter(valid).slice(0,limit[collection]);
 }
 let current=null;
 const report=(message='')=>document.dispatchEvent(new CustomEvent('ict:member-status',{detail:message}));
 const changed=()=>document.dispatchEvent(new Event('ict:member-data'));
 function setGuest(collection,value){
  const key=keys[collection];
  const payload=collection==='watchlist'?{...read(key),watch:value}:value;
  localStorage.setItem(key,JSON.stringify(payload));
 }
 function connect(client,userId){
  if(userId&&current?.userId===userId)return current.ready;
  if(!userId){current=null;changed();report();return Promise.resolve();}
  const member={client,userId,rows:new Map(),pending:new Map(),queue:Promise.resolve(),loaded:false,failed:false};
  current=member;
  changed();
  report('جارٍ تحميل بيانات الحساب…');
  member.ready=Promise.resolve().then(async()=>{
   const {data,error}=await client.from('member_data').select('collection,payload,revision').eq('user_id',userId);
   if(error)throw error;
   if(current!==member)return;
   for(const row of data)if(Object.hasOwn(keys,row.collection))member.rows.set(row.collection,row);
   member.loaded=true;
   changed();report();
  }).catch(()=>{
   if(current===member){member.failed=true;report('تعذّر تحميل بيانات الحساب. أعد تحميل الصفحة للمحاولة.');}
  });
  return member.ready;
 }
 function flush(member){
  member.queue=member.queue.then(async()=>{
   if(current!==member||!member.pending.size)return;
   report('جارٍ حفظ بيانات الحساب…');
   for(const [collection,payload] of member.pending){
    if(current!==member)return;
    const row=member.rows.get(collection);
    const table=member.client.from('member_data');
    const request=row?table.update({payload,revision:row.revision+1}).eq('user_id',member.userId).eq('collection',collection).eq('revision',row.revision):
     table.insert({user_id:member.userId,collection,payload});
    const {data,error}=await request.select('collection,payload,revision').single();
    if(error||!data)throw Error('member_write');
    if(current!==member)return;
    member.rows.set(collection,data);
    if(member.pending.get(collection)===payload)member.pending.delete(collection);
   }
   if(current===member)report();
  }).catch(()=>{if(current===member)report('تعذّرت المزامنة. قد تكون البيانات تغيّرت على جهاز آخر. راجع حسابك قبل مغادرة الصفحة.');});
  return member.queue;
 }
 const get=collection=>current
  ?clean(collection,current.pending.get(collection)??current.rows.get(collection)?.payload)
  :clean(collection,guest(collection));
 function set(collection,value){
  const data=clean(collection,value);
  if(!data)throw Error('member_data_invalid');
  if(!current){setGuest(collection,data);return Promise.resolve();}
  if(!current.loaded)throw Error('member_data_unavailable');
  current.pending.set(collection,data);
  return flush(current);
 }
 async function importGuest(){
  if(!current?.loaded)throw Error('member_data_unavailable');
  const member=current;
  const writes=[];
  for(const collection of Object.keys(keys)){
   const local=clean(collection,guest(collection));
   if(!local?.length)continue;
   const cloud=get(collection)||[];
   const identity=collection==='opportunities'?item=>item.id:item=>item;
   const combined=[...new Map([...local,...cloud].map(item=>[identity(item),item])).values()];
   const cloudIds=new Set(cloud.map(identity));
   const ordered=[...cloud,...combined.filter(item=>!cloudIds.has(identity(item)))];
   writes.push(set(collection,ordered));
  }
  await Promise.all(writes);
  if(current!==member||member.pending.size)throw Error('member_write');
  changed();
 }
 root.ICTMemberData=Object.freeze({connect,get,set,importGuest,isMember:()=>Boolean(current),hasPending:()=>Boolean(current?.pending.size)});
})(window);

// Polling also works through proxies that buffer or do not support event streams.
export function watchRecord(url,{getState,onRecord,onConnection=()=>{},interval=1200,fetcher=fetch}){
 let closed=false,timer,controller;
 async function refresh(){
  if(closed)return;
  const before=getState();controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),10000);
  try{
   const response=await fetcher(url,{cache:'no-store',signal:controller.signal});
   if(!response.ok)throw new Error('Record sync failed');
   const record=await response.json();
   if(closed)return;
   onConnection(true);
   // A concurrent save or paper switch must never be overwritten by an older read.
   if(getState()===before&&record.id===before?.id&&JSON.stringify(record)!==JSON.stringify(before))onRecord(record);
  }catch{if(!closed)onConnection(false);}
  finally{clearTimeout(timeout);if(!closed)timer=setTimeout(refresh,interval);}
 }
 timer=setTimeout(refresh,interval);
 return{close(){closed=true;clearTimeout(timer);controller?.abort();}};
}

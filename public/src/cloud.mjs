async function post(action,body,session){
  const headers={'Content-Type':'application/json'};
  if(session) headers.Authorization='Bearer '+session;
  const response=await fetch('/api/'+action,{method:'POST',headers,body:JSON.stringify(body),
    keepalive:true,signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Server unavailable');
  return data;
}

// One writer per tab. A stale revision stops this queue until a new login.
export async function signIn(action,credentials,status){
  const {session,recovery,snapshot,revision}=await post(action,credentials);
  let rev=revision, queue=Promise.resolve(true), failure='';
  return {
    snapshot,recovery,
    save(record){
      const copy=JSON.parse(JSON.stringify(record));
      status('Syncing…');
      queue=queue.then(async()=>{
        try{
          if(failure)throw Error(failure);
          const result=await post('save',{record:copy,revision:rev},session);
          rev=result.revision;
          status('Cloud saved');
          return true;
        }catch(e){
          if(e.message.includes('Log in again'))failure=e.message;
          status('Unsynced · '+e.message);
          return false;
        }
      });
      return queue;
    },
    flush:()=>queue,
    logout:()=>post('logout',{},session).catch(()=>{})
  };
}

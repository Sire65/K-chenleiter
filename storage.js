(function(){
  const DB_NAME='karriereleiter_v7', DB_VERSION=3; // Name bleibt absichtlich bestehen: V7-Spielstände werden übernommen.
  let dbPromise=null;
  function open(){
    if(dbPromise)return dbPromise;
    dbPromise=new Promise((resolve,reject)=>{
      if(!('indexedDB'in window)){reject(new Error('IndexedDB nicht verfügbar'));return}
      const req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=()=>{
        const db=req.result;
        if(!db.objectStoreNames.contains('state'))db.createObjectStore('state',{keyPath:'id'});
        if(!db.objectStoreNames.contains('attempts')){const s=db.createObjectStore('attempts',{keyPath:'id',autoIncrement:true});s.createIndex('createdAt','createdAt');s.createIndex('category','category');}
        if(!db.objectStoreNames.contains('profile'))db.createObjectStore('profile',{keyPath:'id'});
        if(!db.objectStoreNames.contains('content'))db.createObjectStore('content',{keyPath:'id'});
        if(!db.objectStoreNames.contains('outbox')){const s=db.createObjectStore('outbox',{keyPath:'id',autoIncrement:true});s.createIndex('createdAt','createdAt');}
      };
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    return dbPromise;
  }
  async function tx(store,mode,fn){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction(store,mode);const s=t.objectStore(store);let result;try{result=fn(s)}catch(e){reject(e);return}t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)});}
  async function reqValue(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});}
  const api={
    async saveState(state){const clean=JSON.parse(JSON.stringify(state));clean.current=null;clean.answered=false;clean.sequence=[];clean.matchLeft=null;clean.matchRight=null;await tx('state','readwrite',s=>s.put({id:'main',value:clean,updatedAt:new Date().toISOString()}));try{localStorage.setItem('karriereleiter_v8_backup',JSON.stringify(clean))}catch(e){}},
    async loadState(){try{const db=await open();const t=db.transaction('state','readonly');const value=await reqValue(t.objectStore('state').get('main'));if(value?.value)return value.value}catch(e){}try{return JSON.parse(localStorage.getItem('karriereleiter_v8_backup')||localStorage.getItem('karriereleiter_v7_backup')||'null')}catch(e){return null}},
    async clearState(){try{await tx('state','readwrite',s=>s.delete('main'))}catch(e){}try{localStorage.removeItem('karriereleiter_v8_backup');localStorage.removeItem('karriereleiter_v7_backup')}catch(e){}},
    async addAttempt(attempt){const item={...attempt,localAttemptId:crypto.randomUUID?.()||('a-'+Date.now()+'-'+Math.random().toString(36).slice(2)),createdAt:new Date().toISOString(),synced:false};let id=null;try{const db=await open();id=await reqValue(db.transaction('attempts','readwrite').objectStore('attempts').add(item));await tx('outbox','readwrite',s=>s.add({type:'attempt',payload:{...item,id},createdAt:item.createdAt}))}catch(e){}return id},
    async recentAttempts(limit=20){try{const db=await open();const store=db.transaction('attempts','readonly').objectStore('attempts');const req=store.openCursor(null,'prev');return await new Promise((resolve,reject)=>{const out=[];req.onsuccess=()=>{const c=req.result;if(c&&out.length<limit){out.push(c.value);c.continue()}else resolve(out)};req.onerror=()=>reject(req.error)})}catch(e){return[]}},
    async saveProfile(profile){await tx('profile','readwrite',s=>s.put({id:'main',...profile,updatedAt:new Date().toISOString()}))},
    async cacheContent(items,version='v7'){try{const db=await open();await new Promise((resolve,reject)=>{const t=db.transaction('content','readwrite'),s=t.objectStore('content');s.put({id:'catalog-meta',version,count:items.length,updatedAt:new Date().toISOString()});for(const item of items)s.put({id:'q:'+item.id,value:item,version});t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}catch(e){}},
    async contentMeta(){try{const db=await open();return await reqValue(db.transaction('content','readonly').objectStore('content').get('catalog-meta'))}catch(e){return null}},
    async loadProfile(){try{const db=await open();return await reqValue(db.transaction('profile','readonly').objectStore('profile').get('main'))||null}catch(e){return null}},
    async getOutbox(limit=50){try{const db=await open();const store=db.transaction('outbox','readonly').objectStore('outbox');return await reqValue(store.getAll(null,limit))||[]}catch(e){return[]}},
    async deleteOutbox(id){try{await tx('outbox','readwrite',s=>s.delete(id))}catch(e){}},
    async status(){try{await open();return{ok:true,engine:'IndexedDB',db:DB_NAME}}catch(e){return{ok:false,engine:'localStorage',error:String(e)}}}
  };
  window.KarriereStorage=api;
})();

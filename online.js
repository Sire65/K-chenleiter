(function(){
  const listeners={presence:new Set(),challenge:new Set(),status:new Set(),duel:new Set()};
  let client=null,channel=null,profile={id:null,name:'Spieler',rank:'Praktikant',professions:['Küche']},players=[],connected=false,pending=new Map();
  const emit=(type,payload)=>listeners[type].forEach(fn=>{try{fn(payload)}catch(e){}});
  const uid=()=>profile.id||('local-'+Math.random().toString(36).slice(2));
  function findClient(){return client||window.KCFuturaSupabase?.client||window.FuturaSupabase?.client||window.supabaseClient||null}
  function normalizedPresence(){if(!channel)return[];const state=channel.presenceState?.()||{};return Object.values(state).flat().map(x=>x).filter(x=>x?.id&&x.id!==profile.id)}
  async function connect(){
    const c=findClient();if(!c?.channel){setStatus(false,'Supabase nicht verbunden');return false}client=c;
    try{
      if(channel)try{await client.removeChannel(channel)}catch(e){}
      channel=client.channel('karriereleiter:lobby',{config:{private:true,presence:{key:profile.id||uid()}}})
        .on('presence',{event:'sync'},()=>{players=normalizedPresence();emit('presence',players)})
        .on('broadcast',{event:'challenge'},({payload})=>handleChallenge(payload))
        .on('broadcast',{event:'challenge-response'},({payload})=>handleResponse(payload))
        .on('broadcast',{event:'duel-progress'},({payload})=>emit('duel',payload))
        .subscribe(async status=>{
          if(status==='SUBSCRIBED'){connected=true;setStatus(true,'Online');await channel.track({...profile,online_at:new Date().toISOString(),status:'bereit'});syncOutbox()}
          else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){connected=false;setStatus(false,'Verbindung unterbrochen')}
        });
      return true;
    }catch(e){setStatus(false,'Supabase-Fehler');return false}
  }
  function setStatus(ok,text){connected=ok;emit('status',{connected:ok,text})}
  async function setProfile(p){profile={...profile,...p};if(!profile.id)profile.id=crypto.randomUUID?.()||('p-'+Date.now()+'-'+Math.random().toString(36).slice(2));try{await window.KarriereStorage?.saveProfile(profile)}catch(e){}if(channel&&connected)try{await channel.track({...profile,online_at:new Date().toISOString(),status:'bereit'})}catch(e){}return profile}
  function handleChallenge(p){if(!p||p.to!==profile.id)return;pending.set(p.challengeId,p);emit('challenge',p)}
  function handleResponse(p){if(!p||p.to!==profile.id)return;const original=pending.get(p.challengeId);emit('challenge',{...p,original,response:true})}
  async function sendChallenge(to,questionIds){if(!channel||!connected)return false;const payload={challengeId:crypto.randomUUID?.()||String(Date.now()),from:profile.id,fromName:profile.name,fromRank:profile.rank,to,questionIds,createdAt:new Date().toISOString()};pending.set(payload.challengeId,payload);await channel.send({type:'broadcast',event:'challenge',payload});return payload}
  async function respondChallenge(challenge,accepted){if(!channel||!connected)return false;await channel.send({type:'broadcast',event:'challenge-response',payload:{challengeId:challenge.challengeId,from:profile.id,fromName:profile.name,to:challenge.from,accepted,questionIds:challenge.questionIds}});return true}
  async function sendDuelProgress(payload){if(channel&&connected)await channel.send({type:'broadcast',event:'duel-progress',payload:{...payload,playerId:profile.id,name:profile.name}})}
  async function syncOutbox(){const c=findClient();if(!c?.from||!window.KarriereStorage)return;const rows=await window.KarriereStorage.getOutbox(30);for(const row of rows){if(row.type!=='attempt')continue;try{const userId=(await c.auth?.getUser?.())?.data?.user?.id;if(!userId)break;const p=row.payload;const {error}=await c.from('karriereleiter_results').upsert({user_id:userId,local_attempt_id:String(p.localAttemptId||p.id||''),question_key:p.questionKey,profession:p.profession||'Küche',category:p.category,rank:p.rank,correct:p.correct,response_ms:p.responseMs,used_joker:p.usedJoker||false,score_delta:p.scoreDelta||0,repeat_attempt:!!p.repeat,original_correct:typeof p.originalCorrect==='boolean'?p.originalCorrect:null,created_at:p.createdAt},{onConflict:'user_id,local_attempt_id'});if(!error)await window.KarriereStorage.deleteOutbox(row.id)}catch(e){break}}
  }
  window.KarriereOnline={
    setClient(c){client=c;return connect()},connect,setProfile,getProfile:()=>({...profile}),getPlayers:()=>players,isConnected:()=>connected,
    on(type,fn){listeners[type]?.add(fn);return()=>listeners[type]?.delete(fn)},sendChallenge,respondChallenge,sendDuelProgress,syncOutbox,
    async init(){const p=await window.KarriereStorage?.loadProfile?.();if(p)profile={...profile,...p};if(!profile.id)await setProfile({name:profile.name});await connect();return profile}
  };
  window.KarriereleiterOnlineBridge={setSupabaseClient:c=>window.KarriereOnline.setClient(c),setProfile:p=>window.KarriereOnline.setProfile(p)};
})();

// KC Küchenleiter -> KC Communication integration adapter.
// No provider secrets are stored in this repository.
export function createKcCommunication(supabaseClient) {
  if (!supabaseClient?.functions?.invoke) throw new Error('Supabase client fehlt');
  const SOURCE='kc-kuechenleiter';
  async function send(eventKey, recipients, variables={}, options={}) {
    const {data,error}=await supabaseClient.functions.invoke('kc-communication-router',{body:{
      sourceProgram:SOURCE,
      eventKey,
      recipients:Array.isArray(recipients)?recipients:[],
      variables:{programName:'KC Küchenleiter',eventName:eventKey,...variables},
      priority:options.priority||'normal',
      testOnly:options.testOnly===true,
      correlationId:options.correlationId||`kuechenleiter-${Date.now()}`
    }});
    if(error) throw error;
    return data;
  }
  return {
    sourceProgram:SOURCE,
    send,
    test:(recipients,message='KC Küchenleiter Kommunikationstest')=>send('communication_test',recipients,{message},{testOnly:true}),
    warning:(recipients,message)=>send('system_warning',recipients,{message},{priority:'high'}),
    error:(recipients,message)=>send('system_error',recipients,{message},{priority:'critical'})
  };
}

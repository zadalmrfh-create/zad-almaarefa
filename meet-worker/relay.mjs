// Only decorate the individual, admitted socket's room update. Never persist relay credentials.
export function withRelay(data,client,env){
 if(data.type!=='room'||!client?.live||client.room!==data.id||data.selfId!==(client.peerId||client.uid))return data;
 const host=String(env.MEET_TURN_HOST||'').trim().toLowerCase().replace(/^turn:/,'').replace(/:3478$/,'');
 const username=env.MEET_TURN_USER,credential=env.MEET_TURN_PASSWORD;
 if(!/^(?:[a-z0-9-]+\.)+expressturn\.com$/.test(host)||host.length>253||!username||!credential)return data;
 return {...data,relay:{urls:['udp','tcp'].map(t=>'turn:'+host+':3478?transport='+t),username,credential}}
}

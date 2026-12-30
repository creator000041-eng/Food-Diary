import {DurableObject} from 'cloudflare:workers';

const cors={
 'Access-Control-Allow-Origin':'https://creator000041-eng.github.io',
 'Access-Control-Allow-Headers':'Authorization, If-Match, Content-Type',
 'Access-Control-Allow-Methods':'GET, PUT, OPTIONS',
 'Access-Control-Expose-Headers':'ETag',
 'Cache-Control':'no-store'
};
const reply=(status,body=null,tag='')=>new Response(body,{status,headers:{...cors,ETag:tag}});
export default {
 async fetch(request,env){
  if(new URL(request.url).pathname!=='/diary')return reply(404);
  if(request.method==='OPTIONS')return reply(204);
  if(!env.ACCESS_TOKEN||request.headers.get('Authorization')!=='Bearer '+env.ACCESS_TOKEN)return reply(401);
  if(!['GET','PUT'].includes(request.method))return reply(405);
  return env.STORE.getByName('personal').fetch(request);
 }
};

export class Diary extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);
  this.sql=ctx.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS diary(id INTEGER PRIMARY KEY,revision TEXT,data BLOB)');
 }
 async fetch(request){
  if(request.method==='GET'){
   const [row]=this.sql.exec('SELECT revision,data FROM diary WHERE id=1');
   return row?reply(200,row.data,row.revision):reply(204,null,'"empty"');
  }
  const data=await request.arrayBuffer();
  if(data.byteLength<28||data.byteLength>1900000)return reply(413);
  // No await between the revision check and the SQLite write.
  const [row]=this.sql.exec('SELECT revision FROM diary WHERE id=1');
  if(request.headers.get('If-Match')!==(row?.revision??'"empty"'))return reply(412);
  const revision='"'+crypto.randomUUID()+'"';
  this.sql.exec('INSERT OR REPLACE INTO diary VALUES(1,?,?)',revision,data);
  return reply(204,null,revision);
 }
}

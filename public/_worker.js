export function createHandler({db,media,assets,token:secret}){return async function(req){
 const u=new URL(req.url), p=u.pathname;
 if(p==='/api/public/content'&&req.method==='GET'){try{const lang=u.searchParams.get('lang')||'vi';if(!['vi','en','zh-cn'].includes(lang))return new Response('Invalid language',{status:400});const r=await db.prepare("SELECT id,kind,lang,title,body FROM content WHERE status='published' AND lang=? ORDER BY updated_at DESC LIMIT 100").bind(lang).all();return Response.json(r.results,{headers:{'Cache-Control':'no-store'}})}catch{return new Response('Unavailable',{status:503})}}
 if(!p.startsWith('/api/cms/'))return assets(req);
 const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
 // Fail closed until Cloudflare Access is configured and JWT validation is available.
 if(!secret||secret.length<32)return json({error:'CMS chưa được cấu hình'},503);
 const token=req.headers.get('Authorization')||'';
 const enc=new TextEncoder(), a=enc.encode(token), b=enc.encode('Bearer '+secret);
 let diff=a.length^b.length;for(let i=0;i<b.length;i++)diff|=(a[i]||0)^b[i];
 if(diff)return json({error:'Không có quyền'},401);
 if(req.method!=='GET'&&req.headers.get('Origin')!==u.origin)return json({error:'Origin không hợp lệ'},403);
 try{
 if(p==='/api/cms/media'&&req.method==='GET'){const r=await media.list({limit:100,cursor:u.searchParams.get('cursor')||undefined});return json({items:r.objects.map(o=>({key:o.key,size:o.size})),cursor:r.truncated?r.cursor:null});}
 if(p==='/api/cms/media'&&req.method==='POST'){
 const f=await req.formData(), file=f.get('file'), category=f.get('category');
 if(!['products','frozen','processing','warehouse','orchard','news','banners'].includes(category)||!file||typeof file==='string'||file.size>5000000||file.type!=='image/webp')return json({error:'Ảnh WebP tối đa 5 MB'},400);
 const bytes=new Uint8Array(await file.arrayBuffer());if(String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP')return json({error:'File không hợp lệ'},400);
 const key=category+'/'+crypto.randomUUID()+'.webp';await media.put(key,bytes,{httpMetadata:{contentType:'image/webp',cacheControl:'public,max-age=31536000,immutable'}});return json({key},201);}
 if(p==='/api/cms/content'&&req.method==='GET'){const r=await db.prepare('SELECT * FROM content ORDER BY updated_at DESC LIMIT 200').all();return json(r.results);}
 if(p==='/api/cms/content'&&req.method==='POST'){const x=await req.json();if(!['product','service','home','news','settings'].includes(x.kind)||!['vi','en','zh-cn'].includes(x.lang)||typeof x.title!=='string'||x.title.length>300||typeof x.body!=='string'||x.body.length>50000)return json({error:'Dữ liệu không hợp lệ'},400);if(x.id!=null&&(typeof x.id!=='string'||x.id.length>100))return json({error:'Invalid ID'},400);const id=x.id||crypto.randomUUID();await db.prepare('INSERT INTO content(id,kind,lang,title,body,status) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,lang=excluded.lang,title=excluded.title,body=excluded.body,status=excluded.status,updated_at=CURRENT_TIMESTAMP').bind(id,x.kind,x.lang,x.title,x.body,'draft').run();return json({id});}
 if(p==='/api/cms/publish'&&req.method==='POST'){const x=await req.json();if(typeof x.id!=='string'||!['draft','published'].includes(x.status))return json({error:'Invalid request'},400);await db.prepare('UPDATE content SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(x.status,x.id).run();return json({ok:true});}
 if(p==='/api/cms/export'&&req.method==='GET'){const r=await db.prepare('SELECT * FROM content ORDER BY id').all();return json({version:1,content:r.results});}
 if(p==='/api/cms/delete'&&req.method==='POST'){const x=await req.json();if(typeof x.id!=='string')return json({error:'Invalid ID'},400);await db.prepare("DELETE FROM content WHERE id=? AND status='draft'").bind(x.id).run();return json({ok:true});}
 return json({error:'Not found'},404);
 }catch(e){console.error(e);return json({error:'Lỗi hệ thống'},500);}
};}
export default {fetch(req,env){return createHandler({db:env.DB,media:env.MEDIA,assets:r=>env.ASSETS.fetch(r),token:env.CMS_TOKEN})(req)}};
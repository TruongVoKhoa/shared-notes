const json = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, PUT, OPTIONS"}});
const now = () => new Date().toISOString();
const enc = new TextEncoder();
async function hash(value){ const bytes=await crypto.subtle.digest("SHA-256",enc.encode(value)); return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join(""); }
function newToken(){ const b=crypto.getRandomValues(new Uint8Array(32)); return [...b].map(x=>x.toString(16).padStart(2,"0")).join(""); }
function initialBoard(){return {title:"Bảng ghi chú của tôi",columns:[{id:crypto.randomUUID(),title:"Ý tưởng",cards:[]},{id:crypto.randomUUID(),title:"Đang thực hiện",cards:[]},{id:crypto.randomUUID(),title:"Lưu trữ",cards:[]}]};}
async function authorized(request,env){const token=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"") || new URL(request.url).searchParams.get("token");if(!token)return null;return await env.DB.prepare("SELECT id, board_json, revision FROM boards WHERE token_hash=?").bind(await hash(token)).first();}
export default {
 async fetch(request,env){
  if(request.method==="OPTIONS")return new Response(null,{headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, PUT, OPTIONS"}});
  const url=new URL(request.url), path=url.pathname;
  try{
   if(path==="/api/boards"&&request.method==="POST"){
    const token=newToken(), id=crypto.randomUUID(), stamp=now(), board=initialBoard();
    await env.DB.prepare("INSERT INTO boards(id,token_hash,board_json,revision,created_at,updated_at) VALUES(?,?,?,1,?,?)").bind(id,await hash(token),JSON.stringify(board),stamp,stamp).run();
    return json({token,board,revision:1});
   }
   const row=await authorized(request,env); if(!row)return json({error:"Đường dẫn bảng không hợp lệ hoặc thiếu mã chia sẻ."},401);
   if(path==="/api/board"&&request.method==="GET")return json({board:JSON.parse(row.board_json),revision:row.revision});
   if(path==="/api/board"&&request.method==="PUT"){
    const body=await request.json(); if(!body.board||!Array.isArray(body.board.columns))return json({error:"Dữ liệu bảng không hợp lệ."},400);
    const revision=Number(body.revision);
    if(!Number.isInteger(revision)||revision!==row.revision)return json({error:"Bảng vừa được người khác cập nhật. Hãy tải lại trang trước khi sửa tiếp."},409);
    const nextRevision=revision+1;
    const result=await env.DB.prepare("UPDATE boards SET board_json=?,revision=?,updated_at=? WHERE id=? AND revision=?").bind(JSON.stringify(body.board),nextRevision,now(),row.id,revision).run();
    if(result.meta?.changes!==1)return json({error:"Bảng vừa được người khác cập nhật. Hãy tải lại trang trước khi sửa tiếp."},409);
    return json({revision:nextRevision});
   }
   if(path==="/api/images"&&request.method==="POST"){
    const form=await request.formData(), file=form.get("file");
    if(!file||typeof file==="string")return json({error:"Thiếu tệp ảnh."},400);
    if(!file.type.startsWith("image/"))return json({error:"Chỉ chấp nhận tệp hình ảnh."},415);
    if(file.size>5*1024*1024)return json({error:"Mỗi ảnh tối đa 5 MB."},413);
    const key=`${row.id}/${crypto.randomUUID()}`;
    await env.IMAGES.put(key,file.stream(),{httpMetadata:{contentType:file.type}});
    await env.DB.prepare("INSERT INTO images(key,board_id,content_type,created_at) VALUES(?,?,?,?)").bind(key,row.id,file.type,now()).run();
    return json({url:`${url.origin}/api/images/${encodeURIComponent(key)}`});
   }
   if(path.startsWith("/api/images/")&&request.method==="GET"){
    const key=decodeURIComponent(path.slice("/api/images/".length));
    const meta=await env.DB.prepare("SELECT key FROM images WHERE key=? AND board_id=?").bind(key,row.id).first();
    if(!meta)return new Response("Not found",{status:404});
    const obj=await env.IMAGES.get(key); if(!obj)return new Response("Not found",{status:404});
    const headers=new Headers(); obj.writeHttpMetadata(headers); headers.set("Cache-Control","public, max-age=31536000, immutable"); headers.set("Access-Control-Allow-Origin","*");
    return new Response(obj.body,{headers});
   }
   return json({error:"Không tìm thấy API."},404);
  }catch(e){return json({error:e.message||"Lỗi máy chủ."},500);}
 }
};
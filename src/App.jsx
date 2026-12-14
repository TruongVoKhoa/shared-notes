import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, Moon, Sun, Pin, PinOff, Trash2, ImagePlus, GripVertical, Share2, Download, Upload, Copy, X, LayoutGrid } from "lucide-react";

const API = import.meta.env.VITE_API_BASE || "";
console.log("API =", API);
const starter = { title: "Bảng ghi chú của tôi", columns: [
  { id: crypto.randomUUID(), title: "Ý tưởng", cards: [{id:crypto.randomUUID(), title:"Chào mừng", body:"Thêm ghi chú, hình ảnh và chia sẻ bảng này bằng đường dẫn.", images:[], pinned:true, updatedAt:Date.now()}]},
  { id: crypto.randomUUID(), title: "Đang thực hiện", cards: [] },
  { id: crypto.randomUUID(), title: "Lưu trữ", cards: [] }
]};

function getToken(){ return new URLSearchParams(location.search).get("board"); }
function orderCards(cards){ return [...cards].sort((a,b)=>(Number(b.pinned)-Number(a.pinned)) || (b.updatedAt-a.updatedAt)); }

export default function App(){
  const [token,setToken] = useState(getToken());
  console.log("Token =", token);
  const [board,setBoard] = useState(()=> {
    try { return JSON.parse(localStorage.getItem("notes-demo-board")) || starter; } catch { return starter; }
  });
  const [dark,setDark] = useState(localStorage.getItem("notes-theme")==="dark");
  const [query,setQuery] = useState("");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [drag,setDrag] = useState(null);
  const [syncState,setSyncState] = useState("Chỉ lưu trên thiết bị");
  const fileRef = useRef(null);
  const lastRevision = useRef(0);
  const boardRef = useRef(board);
  boardRef.current = board;

  const notify = (s)=>{ setNotice(s); window.setTimeout(()=>setNotice(""),2600); };
  const saveLocal = useCallback((next)=>{ setBoard(next); localStorage.setItem("notes-demo-board",JSON.stringify(next)); },[]);
  const request = async (path, options={}) => {
    const res = await fetch(`${API}${path}`, { ...options, headers: { ...(options.body instanceof FormData ? {} : {"Content-Type":"application/json"}), ...(token ? {"Authorization":`Bearer ${token}`} : {}), ...(options.headers||{}) }});
    if(!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
    return res.status===204 ? null : res.json();
  };

  useEffect(()=>{ document.documentElement.dataset.theme = dark ? "dark":"light"; localStorage.setItem("notes-theme",dark?"dark":"light"); },[dark]);
  useEffect(()=>{
    if(!token || !API) return;
    let alive=true;
    const sync=async()=>{
      try{
        const data=await request("/api/board");
        if(!alive) return;
        if(data.revision !== lastRevision.current && data.revision > 0){
          lastRevision.current=data.revision;
          saveLocal(data.board);
        }
        setSyncState("Đã kết nối · đồng bộ tự động");
      }catch(e){ setSyncState("Chưa kết nối máy chủ"); }
    };
    sync(); const id=setInterval(sync,4000);
    return ()=>{alive=false;clearInterval(id);};
  },[token, API]);

  const persist = async(next)=>{
    saveLocal(next);
    if(!token || !API){ setSyncState("Bản thử nghiệm · chỉ lưu trên thiết bị"); return; }
    try{
      const result=await request("/api/board",{method:"PUT",body:JSON.stringify({board:next, revision:lastRevision.current})});
      lastRevision.current=result.revision; setSyncState("Đã đồng bộ");
    }catch(e){ setSyncState("Lỗi đồng bộ · dữ liệu vẫn lưu trên thiết bị"); notify("Không đồng bộ được: "+e.message); }
  };

  const addColumn=()=>persist({...board,columns:[...board.columns,{id:crypto.randomUUID(),title:"Cột mới",cards:[]}]});
  const updateColumn=(id,patch)=>persist({...board,columns:board.columns.map(c=>c.id===id?{...c,...patch}:c)});
  const deleteColumn=(id)=>{if(confirm("Xóa cột và toàn bộ ghi chú trong cột?")) persist({...board,columns:board.columns.filter(c=>c.id!==id)});};
  const addCard=(colId)=>persist({...board,columns:board.columns.map(c=>c.id===colId?{...c,cards:[{id:crypto.randomUUID(),title:"",body:"",images:[],pinned:false,updatedAt:Date.now()},...c.cards]}:c)});
  const updateCard=(colId,id,patch)=>persist({...board,columns:board.columns.map(c=>c.id===colId?{...c,cards:c.cards.map(n=>n.id===id?{...n,...patch,updatedAt:Date.now()}:n)}:c)});
  const deleteCard=(colId,id)=>persist({...board,columns:board.columns.map(c=>c.id===colId?{...c,cards:c.cards.filter(n=>n.id!==id)}:c)});
  const addImages=async(colId,id,files)=>{
    const images=[];
    for(const f of files){
      if(!f.type.startsWith("image/")) continue;
      if(token && API){
        const fd=new FormData(); fd.append("file",f);
        try{ const result=await request("/api/images",{method:"POST",body:fd}); images.push(result.url); }
        catch(e){ notify("Tải ảnh lên thất bại: "+e.message); }
      }else{
        if(f.size>1_500_000){notify("Bản demo giới hạn ảnh 1,5 MB/ảnh. Kết nối máy chủ để tải ảnh trực tuyến.");continue;}
        images.push(await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(f);}));
      }
    }
    const col=boardRef.current.columns.find(c=>c.id===colId), card=col?.cards.find(n=>n.id===id);
    if(card && images.length) updateCard(colId,id,{images:[...card.images,...images]});
  };
  const createBoard=async()=>{
    if(!API){notify("Cần cấu hình API Cloudflare trước khi tạo bảng trực tuyến.");return;}
    setBusy(true);
    try{
      const result=await fetch(`${API}/api/boards`,{method:"POST"}).then(async r=>{if(!r.ok)throw Error(await r.text());return r.json();});
      const url=`${location.origin}${location.pathname}?board=${result.token}`;
      history.replaceState(null,"",`?board=${result.token}`); setToken(result.token); lastRevision.current=result.revision||0;
      saveLocal(result.board); await navigator.clipboard?.writeText(url); notify("Đã tạo bảng trực tuyến và sao chép đường dẫn.");
    }catch(e){notify("Không tạo được bảng: "+e.message);} finally{setBusy(false);}
  };
  const share=async()=>{await navigator.clipboard?.writeText(location.href);notify("Đã sao chép đường dẫn chia sẻ.");};
  const exportBoard=()=>{const blob=new Blob([JSON.stringify(board,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="ghi-chu-backup.json";a.click();URL.revokeObjectURL(a.href);};
  const importBoard=(f)=>{const r=new FileReader();r.onload=()=>{try{const v=JSON.parse(r.result);if(!Array.isArray(v.columns))throw Error();persist(v);notify("Đã khôi phục dữ liệu.");}catch{notify("Tệp sao lưu không hợp lệ.");}};r.readAsText(f);};
  const visibleCount=useMemo(()=>board.columns.reduce((n,c)=>n+c.cards.filter(x=>(x.title+" "+x.body).toLowerCase().includes(query.toLowerCase())).length,0),[board,query]);

  const moveCard=(toCol,toIndex)=>{
    if(!drag)return;
    const cols=board.columns.map(c=>({...c,cards:[...c.cards]}));
    const from=cols.find(c=>c.id===drag.col), target=cols.find(c=>c.id===toCol);
    if(!from||!target)return;
    const [item]=from.cards.splice(from.cards.findIndex(x=>x.id===drag.id),1);
    target.cards.splice(toIndex,0,item); setDrag(null); persist({...board,columns:cols});
  };

  return <div className="app">
    <header className="topbar">
      <div className="brand"><div className="brandmark"><LayoutGrid size={19}/></div><div><strong>Ghi chú chung</strong><small>{syncState}</small></div></div>
      <div className="toolbar">
        <div className="search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tìm ghi chú..."/>{query&&<button className="iconbtn" onClick={()=>setQuery("")}><X size={14}/></button>}</div>
        <button className="iconbtn" title={dark?"Giao diện sáng":"Giao diện tối"} onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button>
        <button className="iconbtn" title="Xuất sao lưu" onClick={exportBoard}><Download size={18}/></button>
        <button className="iconbtn" title="Nhập bản sao lưu" onClick={()=>fileRef.current?.click()}><Upload size={18}/></button>
        <input ref={fileRef} hidden type="file" accept="application/json" onChange={e=>e.target.files[0]&&importBoard(e.target.files[0])}/>
        {token?<button className="primary" onClick={share}><Share2 size={16}/> Chia sẻ</button>:<button className="primary" disabled={busy} onClick={createBoard}>{busy?"Đang tạo...":"Tạo bảng trực tuyến"}</button>}
      </div>
    </header>
    <main>
      <div className="boardhead"><div><input className="boardtitle" value={board.title} onChange={e=>persist({...board,title:e.target.value})}/><p>{query?`${visibleCount} kết quả phù hợp`:"Không gian ghi chú của bạn"}</p></div><button className="addcolumn" onClick={addColumn}><Plus size={17}/> Thêm cột</button></div>
      {!token&&<div className="infobar"><strong>Chế độ xem thử:</strong> Dữ liệu hiện lưu trên trình duyệt này. Chọn “Tạo bảng trực tuyến” sau khi cấu hình Cloudflare để chia sẻ và đồng bộ nhiều thiết bị.</div>}
      <section className="columns">
        {board.columns.map(col=><div className="column" key={col.id}>
          <div className="columnhead"><input value={col.title} onChange={e=>updateColumn(col.id,{title:e.target.value})}/><span>{col.cards.length}</span><button className="iconbtn tiny" title="Xóa cột" onClick={()=>deleteColumn(col.id)}><Trash2 size={15}/></button></div>
          <div className="cardlist" onDragOver={e=>e.preventDefault()} onDrop={()=>moveCard(col.id,col.cards.length)}>
            {orderCards(col.cards).filter(n=>(n.title+" "+n.body).toLowerCase().includes(query.toLowerCase())).map((note,index)=><article className="note" key={note.id} draggable onDragStart={()=>setDrag({col:col.id,id:note.id})} onDragEnd={()=>setDrag(null)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.stopPropagation();moveCard(col.id,index);}}>
              <div className="noteactions"><GripVertical size={15} className="grip"/><span className="push"/><button className="iconbtn tiny" title={note.pinned?"Bỏ ghim":"Ghim lên đầu"} onClick={()=>updateCard(col.id,note.id,{pinned:!note.pinned})}>{note.pinned?<Pin size={15} className="pinned"/>:<PinOff size={15}/>}</button><button className="iconbtn tiny" title="Xóa ghi chú" onClick={()=>deleteCard(col.id,note.id)}><Trash2 size={15}/></button></div>
              <input className="notetitle" placeholder="Tiêu đề..." value={note.title} onChange={e=>updateCard(col.id,note.id,{title:e.target.value})}/>
              <textarea placeholder="Viết ghi chú..." rows="3" value={note.body} onChange={e=>updateCard(col.id,note.id,{body:e.target.value})}/>
              {note.images?.length>0&&<div className="images">{note.images.map((src,i)=><div className="imagewrap" key={i}><img src={src} alt="Ảnh đính kèm"/><button onClick={()=>updateCard(col.id,note.id,{images:note.images.filter((_,j)=>j!==i)})}><X size={13}/></button></div>)}</div>}
              <div className="notefooter"><label className="attach"><ImagePlus size={15}/> Thêm ảnh<input type="file" accept="image/*" multiple onChange={e=>addImages(col.id,note.id,[...e.target.files])}/></label>{note.pinned&&<span className="pinlabel"><Pin size={12}/> Đã ghim</span>}</div>
            </article>)}
            <button className="addnote" onClick={()=>addCard(col.id)}><Plus size={16}/> Thêm ghi chú</button>
          </div>
          <div className="columnfoot"><button onClick={()=>deleteColumn(col.id)}>Xóa cột</button></div>
        </div>)}
      </section>
    </main>
    {notice&&<div className="toast">{notice}</div>}
    <footer>Ghi chú chung <span>·</span> Bản khởi đầu v1</footer>
  </div>;
}
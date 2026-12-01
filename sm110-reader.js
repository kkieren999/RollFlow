/* Bounded browser-only reader for the fictional SM110 Data worksheet.
   No network, external links, macros, formulas or third-party scripts. */
"use strict";
window.readFictionalSM110 = async function(file) {
 const fail = msg => {throw new Error("SM110: "+msg)};
 const MAX = 45*1024*1024;
 if(!file || file.size<22 || file.size>12*1024*1024)fail("choose an XLSX up to 12 MB.");
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
 const u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
 const decoder=new TextDecoder("utf-8",{fatal:true});
 let end=-1;
 for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===bytes.length){end=p;break}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail("invalid or multi-disk ZIP.");
 const count=u16(end+10),offset=u32(end+16),size=u32(end+12);
 if(!count||count>1000||offset+size!==end)fail("invalid ZIP directory.");
 let total=0,pos=offset;const entries=new Map();
 for(let i=0;i<count;i++){
  if(pos+46>end||u32(pos)!==0x02014b50)fail("invalid ZIP entry.");
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),length=u32(pos+24);
  const n=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),local=u32(pos+42),next=pos+46+n+extra+comment;
  if(next>end||flags&1||![0,8].includes(method)||u16(pos+34)||length>MAX||packed>bytes.length)fail("unsupported ZIP entry.");
  const name=decoder.decode(bytes.subarray(pos+46,pos+46+n));
  if(!name||name.includes("\\")||name.startsWith("/")||name.split("/").includes("..")||entries.has(name))fail("invalid ZIP entry name.");
  total+=length;if(total>MAX)fail("workbook expands beyond the safe limit.");
  entries.set(name,{flags,method,crc,packed,length,local});pos=next;
 }
 if(pos!==end)fail("invalid ZIP directory length.");
 function crc32(data){let c=0xffffffff;for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
 async function read(name){
  const e=entries.get(name);if(!e)fail("required workbook part missing.");
  const p=e.local;if(p+30>offset||u32(p)!==0x04034b50||u16(p+6)!==e.flags||u16(p+8)!==e.method)fail("invalid local ZIP entry.");
  const n=u16(p+26),start=p+30+n+u16(p+28);
  if(start+e.packed>offset||decoder.decode(bytes.subarray(p+30,p+30+n))!==name)fail("invalid ZIP entry boundaries.");
  const compressed=bytes.subarray(start,start+e.packed);
  let out;
  if(e.method===0)out=compressed;
  else{
   if(typeof DecompressionStream==="undefined")fail("this browser cannot decompress XLSX; use current Edge or Chrome.");
   const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
   const chunks=[];let length=0;
   try{for(;;){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>e.length||length>MAX)fail("invalid expanded size.");chunks.push(r.value)}}finally{await reader.cancel().catch(()=>{})}
   out=new Uint8Array(length);let at=0;for(const chunk of chunks){out.set(chunk,at);at+=chunk.length}
  }
  if(out.length!==e.length||crc32(out)!==e.crc)fail("workbook integrity check failed.");
  const text=decoder.decode(out);if(/<!DOCTYPE|<!ENTITY/i.test(text))fail("XML declarations are not allowed.");
  const xml=new DOMParser().parseFromString(text,"application/xml");
  if(xml.getElementsByTagName("parsererror").length)fail("invalid workbook XML.");return xml;
 }
 const all=(node,tag)=>Array.from(node.getElementsByTagNameNS("*",tag));
 const wb=await read("xl/workbook.xml"),rel=await read("xl/_rels/workbook.xml.rels");
 const sheets=all(wb,"sheet").filter(x=>x.getAttribute("name")==="Data");if(sheets.length!==1)fail("expected one Data worksheet.");
 const rid=sheets[0].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id");
 const links=all(rel,"Relationship").filter(x=>x.getAttribute("Id")===rid);if(!rid||links.length!==1)fail("missing worksheet reference.");
 const link=links[0],target=link.getAttribute("Target")||"";
 if(link.getAttribute("TargetMode")==="External"||!String(link.getAttribute("Type")).endsWith("/worksheet"))fail("invalid worksheet reference.");
 const path=target.startsWith("/")?target.slice(1):"xl/"+target;
 if(!/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(path))fail("unexpected worksheet path.");
 let strings=[];
 if(entries.has("xl/sharedStrings.xml")){
  const ss=await read("xl/sharedStrings.xml");strings=all(ss,"si").map(x=>all(x,"t").map(t=>t.textContent).join(""));
  if(strings.length>100000)fail("too many shared strings.");
 }
 const ws=await read(path),cells=new Map();let maxRow=5;
 for(const cell of all(ws,"c")){
  const addr=cell.getAttribute("r")||"",m=/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(addr);
  if(!m)fail("invalid worksheet cell reference.");
  const row=Number(m[2]);if(row>2530)fail("unexpected student list size.");
  if(!["A","B","C","D"].includes(m[1]))continue;
  if(cells.has(addr)||all(cell,"f").length)fail("duplicate cells or formulas in the student list.");
  const type=cell.getAttribute("t"),raw=all(cell,"v")[0]?.textContent||"";let value=raw;
  if(type==="s"){if(!/^\d+$/.test(raw)||Number(raw)>=strings.length)fail("invalid shared string.");value=strings[Number(raw)]}
  else if(type==="inlineStr")value=all(cell,"t").map(t=>t.textContent).join("");
  else if(type&&!["n","str"].includes(type))fail("unsupported student cell type.");
  cells.set(addr,value.trim());maxRow=Math.max(maxRow,row);
 }
 if(!/enrolment\s+status\s*:\s*active\b/i.test(cells.get("A4")||""))fail("export with Enrolment Status: Active.");
 const header=["Student Name","EQ ID","Roll Class","Year"];
 if(header.some((h,i)=>cells.get("ABCD"[i]+"5")!==h))fail("unexpected student-list headings.");
 const rows=[header];
 for(let r=6;r<=maxRow;r++){const row=[..."ABCD"].map(c=>cells.get(c+r)||"");if(row.some(Boolean))rows.push(row)}
 if(rows.length<2||rows.length>2501)fail("expected 1–2500 students.");
 return rows.map(row=>row.map(v=>'"'+v.replace(/"/g,'""')+'"').join(",")).join("\n");
};

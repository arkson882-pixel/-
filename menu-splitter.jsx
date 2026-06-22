import { useState, useRef } from "react";

// ── helpers ───────────────────────────────────────────────────────────────────
function toBase64(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(file);});}
function fmtDate(d,lang="th"){
  const pad=n=>String(n).padStart(2,"0");
  const hm=`${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if(lang==="en"){
    const days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
    const m=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${days[d.getDay()]} ${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear()}  ${hm}`;
  }
  const days=["อา","จ","อ","พ","พฤ","ศ","ส"];
  const m=["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."];
  return `${days[d.getDay()]} ${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear()+543}  ${hm}`;
}
function fmtMY(d,lang="th"){
  if(lang==="en"){
    const m=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${m[d.getMonth()]} ${d.getFullYear()}`;
  }
  const m=["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."];
  return `${m[d.getMonth()]} ${d.getFullYear()+543}`;
}

// ── หน้าคนแทนตัวอักษร (เด็กจำหน้าได้ง่ายกว่าเลข/ตัวอักษร) ──────────────────────
const FACES=["🦊","🐻","🐼","🐶","🐱","🐰","🦁","🐸","🐵","🐯","🐨","🐷","🦄","🐙","🦋","🐢","🐧","🦒","🐳","🐝"];
const FACE_COLORS=["#C8845E","#7A9B76","#5B7FA6","#E8C468","#B07AA8","#D97B66","#6FA088","#C9A45C","#8FA8C7","#D4866E","#79A87E","#C77F94","#A88B5F","#6B9B8F","#C99A6B","#8B95C9","#D19A6E","#5F9B9B","#C9826E","#7FA86F"];

// ── math ──────────────────────────────────────────────────────────────────────
function splitAmt(price,n,rnd){
  if(!rnd){const s=price/n;return Array.from({length:n},()=>s);}
  const base=Math.floor(price/n);let rem=price-base*n;
  return Array.from({length:n},()=>{const x=rem>0?1:0;rem-=x;return base+x;});
}
function calcTotals(items,np,rnd){
  const t=Array(np).fill(0);
  for(const it of items){
    if(!it.eaters.length)continue;
    const tot=it.price*(it.qty||1);
    splitAmt(tot,it.eaters.length,rnd).forEach((s,i)=>{t[it.eaters[i]]+=s;});
  }
  return t;
}
function fmt(v,rnd){return rnd?String(Math.round(v)):v.toFixed(2);}
function owed(names,totals){return names.map((n,i)=>({n,a:totals[i]})).filter((_,i)=>i!==0&&totals[i]>0);}

// ── bond ──────────────────────────────────────────────────────────────────────
function calcBond(hist,a,b){const now=Date.now(),mo=30*24*60*60*1e3;const c=hist.filter(r=>now-new Date(r.date).getTime()<=mo&&r.names.includes(a)&&r.names.includes(b)).length;return{c,pct:Math.min(100,Math.round(c/10*100))};}
function bLabel(p){if(p>=100)return{l:"🔥 ซี้มาก!",c:"#C8845E"};if(p>=70)return{l:"😊 สนิท",c:"#E8C468"};if(p>=40)return{l:"🙂 พอกัน",c:"#7A9B76"};if(p>=10)return{l:"👋 นานๆ ที",c:"#5B7FA6"};return{l:"😶 ห่างเหิน",c:"#A89A8C"};}

// ── recap ─────────────────────────────────────────────────────────────────────
function recap(hist,lang="th"){
  const m={};
  hist.forEach(r=>{const d=new Date(r.date),k=`${d.getFullYear()}-${d.getMonth()}`;
    if(!m[k])m[k]={lbl:fmtMY(d,lang),tot:0,cnt:0,ppl:{},items:{}};
    m[k].tot+=r.grandTotal;m[k].cnt++;
    r.names.forEach(n=>{m[k].ppl[n]=(m[k].ppl[n]||0)+1;});
    r.items.forEach(it=>{m[k].items[it.name]=(m[k].items[it.name]||0)+1;});
  });
  return Object.values(m).slice(0,6);
}

// ── Invite Link ─────────────────────────────────────────────────────────────
function encodeInviteLink(names, items, vat, rnd){
  const payload={names,items:items.map(it=>({n:it.name,p:it.price,q:it.qty,e:it.eaters,tk:it.tagKey||null})),vat,rnd,t:Date.now()};
  const json=JSON.stringify(payload);
  const b64=btoa(unescape(encodeURIComponent(json)));
  const base=window.location.origin+window.location.pathname;
  return `${base}#join=${b64}`;
}
function decodeInviteLink(hash){
  try{
    const m=hash.match(/join=([^&]+)/);
    if(!m)return null;
    const json=decodeURIComponent(escape(atob(m[1])));
    return JSON.parse(json);
  }catch{return null;}
}

// ── Debt Simplification ─────────────────────────────────────────────────────
function buildNetBalances(hist){
  const net={};
  hist.forEach(rec=>{
    const ns=rec.names, totals=rec.personTotals||[];
    const host=ns[0];
    net[host]=(net[host]||0)+rec.grandTotal;
    ns.forEach((n,i)=>{ net[n]=(net[n]||0)-(totals[i]||0); });
  });
  return net;
}
function simplifyDebts(net){
  const creditors=[],debtors=[];
  Object.entries(net).forEach(([n,v])=>{
    const r=Math.round(v*100)/100;
    if(r>0.5)creditors.push({n,v:r});
    else if(r<-0.5)debtors.push({n,v:-r});
  });
  creditors.sort((a,b)=>b.v-a.v);
  debtors.sort((a,b)=>b.v-a.v);
  const txns=[];
  let i=0,j=0;
  while(i<debtors.length&&j<creditors.length){
    const d=debtors[i],c=creditors[j];
    const amt=Math.min(d.v,c.v);
    if(amt>0.5)txns.push({from:d.n,to:c.n,amount:Math.round(amt)});
    d.v-=amt;c.v-=amt;
    if(d.v<=0.5)i++;
    if(c.v<=0.5)j++;
  }
  return txns;
}

// ── storage ───────────────────────────────────────────────────────────────────
const K={u:"msp_u",s:"msp_s",m:u=>`msp_m_${u||"g"}`,q:u=>`msp_q_${u||"g"}`,p:u=>`msp_p_${u||"g"}`,sq:u=>`msp_sq_${u||"g"}`,pd:id=>`msp_pd_${id}`,rnd:"msp_rnd"};
const lg=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
const ls=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const getUsers=()=>lg(K.u)||{};
const saveUser=(id,d)=>{const u=getUsers();u[id]=d;ls(K.u,u);};
const getSess=()=>lg(K.s)||null;
const setSess=id=>ls(K.s,id);
const clrSess=()=>localStorage.removeItem(K.s);
const getMeals=u=>lg(K.m(u))||[];
const saveMeals=(u,h)=>ls(K.m(u),h);
const getQR=u=>{try{return localStorage.getItem(K.q(u))||"";}catch{return "";}};
const saveQR=(u,d)=>{try{localStorage.setItem(K.q(u),d);}catch{}};
const getPhone=u=>{try{return localStorage.getItem(K.p(u))||"";}catch{return "";}};
const savePhone=(u,v)=>{try{localStorage.setItem(K.p(u),v);}catch{}};
const getSquads=u=>lg(K.sq(u))||[];
const saveSquads=(u,s)=>ls(K.sq(u),s);
const getPaid=id=>lg(K.pd(id))||{};
const savePaid=(id,d)=>ls(K.pd(id),d);

// ── html2canvas loader ────────────────────────────────────────────────────────
async function loadH2C(){
  if(window.html2canvas)return window.html2canvas;
  return new Promise((res,rej)=>{
    const s=document.createElement("script");
    s.src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
    s.onload=()=>res(window.html2canvas);s.onerror=rej;
    document.head.appendChild(s);
  });
}
async function exportImg(el,dl=false){
  const h2c=await loadH2C();
  const canvas=await h2c(el,{backgroundColor:"#ffffff",scale:2,useCORS:true,allowTaint:true,logging:false});
  if(dl){const a=document.createElement("a");a.download=`receipt_${Date.now()}.png`;a.href=canvas.toDataURL("image/png");a.click();return "dl";}
  return new Promise(res=>{
    canvas.toBlob(async blob=>{
      try{await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);res("cp");}
      catch{const a=document.createElement("a");a.download=`receipt_${Date.now()}.png`;a.href=URL.createObjectURL(blob);a.click();res("dl");}
    },"image/png");
  });
}

// ── PromptPay Deep Link ───────────────────────────────────────────────────────
function openPromptPay(phone, amount){
  const target = encodeURIComponent((phone||"").replace(/-/g,""));
  const amt = encodeURIComponent(amount);
  const url = `promptpay://pay?target=${target}&amount=${amt}`;
  window.location.href = url;
}

const QUICK_TAGS=[
  {key:"tagWater",icon:"💧"},{key:"tagIce",icon:"🧊"},{key:"tagBeer",icon:"🍺"},
  {key:"tagSharedDish",icon:"🍲"},{key:"tagSingleDish",icon:"🍛"},{key:"tagDessert",icon:"🍰"},
];

// ══════════════════════════════════════════════════════════════════════════
// i18n — ไทย/อังกฤษ (UI labels เท่านั้น ข้อมูลผู้ใช้ไม่ถูกแปล)
// ══════════════════════════════════════════════════════════════════════════
const LANG_KEY="msp_lang";
const getLang=()=>{try{return localStorage.getItem(LANG_KEY)||"th";}catch{return "th";}};
const setLang=l=>{try{localStorage.setItem(LANG_KEY,l);}catch{}};

const DICT={
  // login
  appName:{th:"เพื่อนซี้",en:"Buddy"},
  appTag:{th:"กดง่าย หารง่าย จบในที่เดียว",en:"Tap easy, split easy, all done here"},
  login:{th:"เข้าสู่ระบบ",en:"Log in"},
  register:{th:"สมัครใหม่",en:"Sign up"},
  myName:{th:"ชื่อของเรา",en:"Your name"},
  username:{th:"ชื่อผู้ใช้",en:"Username"},
  password:{th:"รหัสผ่าน",en:"Password"},
  signUpNow:{th:"สมัครเลย",en:"Sign up"},
  tryFirst:{th:"👤 ลองเล่นก่อน (ไม่ต้องสมัคร)",en:"👤 Try it first (no sign up)"},
  fillAllFields:{th:"กรุณากรอกให้ครบนะ",en:"Please fill in everything"},
  wrongLogin:{th:"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",en:"Wrong username or password"},
  passTooShort:{th:"รหัสผ่านต้องมีอย่างน้อย 4 ตัว",en:"Password needs at least 4 characters"},
  usernameTaken:{th:"ชื่อผู้ใช้นี้มีอยู่แล้ว",en:"This username is taken"},
  signUpSuccess:{th:"สมัครสำเร็จแล้ว! เข้าสู่ระบบได้เลย",en:"Signed up! You can log in now"},
  invalidFile:{th:"ไฟล์ไม่ถูกต้อง",en:"Invalid file"},

  // home
  hostDefaultName:{th:"เจ้ามือ",en:"Host"},
  tryMode:{th:"โหมดทดลองใช้",en:"Trial mode"},
  greeting:{th:"สวัสดี",en:"Hi"},
  greetingSub:{th:"กดปุ่มใหญ่ด้านล่างเริ่มได้เลย",en:"Tap the big button below to start"},
  startMeal:{th:"☕ เริ่มมื้อใหม่",en:"☕ Start a meal"},
  viewHistory:{th:"🕐 ดูประวัติ",en:"🕐 View history"},
  meals:{th:"มื้อ",en:"meals"},
  closeIt:{th:"✕ ปิด",en:"✕ Close"},
  closeBanner:{th:"ปิด",en:"Close"},
  friendsBond:{th:"💜 เพื่อนซี้",en:"💜 Friends"},
  debtTotal:{th:"⚖️ หนี้รวม",en:"⚖️ Net debt"},
  myProfile:{th:"โปรไฟล์รับเงินของฉัน",en:"My payment profile"},
  promptpayNumber:{th:"เบอร์พร้อมเพย์",en:"PromptPay number"},
  qrReceive:{th:"QR รับเงิน",en:"Payment QR"},
  qrReady:{th:"✅ พร้อมใช้แล้ว",en:"✅ Ready to use"},
  change:{th:"เปลี่ยน",en:"Change"},
  delete:{th:"ลบ",en:"Delete"},
  addQrPhoto:{th:"📷 เพิ่มรูป QR",en:"📷 Add QR photo"},
  backup:{th:"💾 สำรองข้อมูล",en:"💾 Backup"},
  restore:{th:"📂 นำเข้าข้อมูล",en:"📂 Restore"},
  logout:{th:"ออกจากระบบ",en:"Log out"},
  confirmRestore:{th:"นำเข้า {n} มื้อ จากไฟล์นี้?\n(ข้อมูลเดิมจะถูกแทนที่)",en:"Import {n} meals from this file?\n(Existing data will be replaced)"},
  restoreSuccess:{th:"✅ นำเข้าสำเร็จ {n} มื้ออาหาร",en:"✅ Imported {n} meals successfully"},
  restoreFail:{th:"❌ ไฟล์ไม่ถูกต้อง: ",en:"❌ Invalid file: "},

  // import banner
  inviteFound:{th:"📩 มีคนเชิญมาหารบิล!",en:"📩 Someone invited you to split a bill!"},
  itemsCount:{th:"รายการ",en:"items"},
  joinNow:{th:"✅ เข้าร่วมเลย",en:"✅ Join now"},

  // header titles
  titleSetup:{th:"ใครมาบ้าง",en:"Who's here"},
  titleSelect:{th:"สั่งอะไรกันบ้าง",en:"What did you order"},
  titleSummary:{th:"ใบเสร็จ",en:"Receipt"},
  titleBond:{th:"ความสัมพันธ์",en:"Friendship"},
  titleRecap:{th:"สรุปรายเดือน",en:"Monthly recap"},
  titleDebt:{th:"สรุปหนี้รวม",en:"Net debt"},
  titleDetail:{th:"รายละเอียด",en:"Details"},
  roundingThai:{th:"🇹🇭 กลม",en:"🇹🇭 Round"},
  roundingDecimal:{th:"🌐 ทศนิยม",en:"🌐 Decimal"},

  // setup
  howManyToday:{th:"กี่คนวันนี้?",en:"How many today?"},
  hostIsFirst:{th:"คนแรก 👑 คือคนที่ออกเงินก่อน",en:"Person 1 👑 pays first"},
  usedGroups:{th:"⭐ กลุ่มที่เคยใช้",en:"⭐ Saved groups"},
  people:{th:"คน",en:"people"},
  myNamePlaceholder:{th:"ชื่อของฉัน 👑",en:"My name 👑"},
  friendPlaceholder:{th:"เพื่อนคนที่",en:"Friend"},
  saveThisGroup:{th:"⭐ บันทึกกลุ่มนี้ไว้ใช้ใหม่",en:"⭐ Save this group"},
  groupNamePlaceholder:{th:"ตั้งชื่อกลุ่ม",en:"Name this group"},
  save:{th:"บันทึก",en:"Save"},
  hasVat:{th:"🧾 มี VAT ไหม?",en:"🧾 Add VAT?"},
  noVat:{th:"ไม่มี",en:"None"},
  vatIncludedNote:{th:"ราคาที่ใส่ = รวม VAT {v}% แล้ว",en:"Prices entered already include {v}% VAT"},
  continueBtn:{th:"ไปต่อ →",en:"Continue →"},

  // select
  addMenu:{th:"+ เพิ่มเมนู",en:"+ Add item"},
  addMenuLabel:{th:"เพิ่มเมนู",en:"Add item"},
  quickSplitBtn:{th:"⚡ รู้ยอดรวมแล้ว หารเลย",en:"⚡ I know the total, split now"},
  quickSplitQ:{th:"⚡ ยอดรวมทั้งหมดเท่าไหร่?",en:"⚡ What's the total amount?"},
  splitNow:{th:"หาร!",en:"Split!"},
  cancel:{th:"ยกเลิก",en:"Cancel"},
  perPersonApprox:{th:"คนละ ≈ ฿{v}",en:"≈ ฿{v} each"},
  emptyStateTitle:{th:"กดปุ่ม + เพิ่มเมนู\nหรือ ⚡ หารด่วนได้เลย",en:"Tap + to add an item\nor ⚡ split fast"},
  itemNamePlaceholder:{th:"ชื่อเมนู",en:"Item name"},
  whoEats:{th:"ใครกินด้วย?",en:"Who's eating this?"},
  pickSome:{th:"เลือกบางคน",en:"Pick some"},
  everyone:{th:"ทุกคนเลย",en:"Everyone"},
  perPerson:{th:"คนละ ฿{v}",en:"฿{v} each"},
  itemsTotal:{th:"เมนู • ยอดรวม",en:"items • Total"},
  sendLinkToFriend:{th:"🔗 ส่งลิงก์ให้เพื่อนดู",en:"🔗 Send a link to friends"},
  copyLink:{th:"📋 คัดลอกลิงก์",en:"📋 Copy link"},
  copied:{th:"✅ คัดลอกแล้ว",en:"✅ Copied"},
  makeReceipt:{th:"ออกใบเสร็จ! 🧾",en:"Make receipt! 🧾"},

  // summary / receipt
  sendToLine:{th:"📋 ส่งให้เพื่อนใน LINE",en:"📋 Share with friends"},
  startNewMeal:{th:"☕ เริ่มมื้อใหม่",en:"☕ Start a new meal"},
  copyImage:{th:"📋 คัดลอกรูป",en:"📋 Copy image"},
  saveImage:{th:"📸 บันทึกรูป",en:"📸 Save image"},
  waitASec:{th:"⏳ รอแป๊บ",en:"⏳ Wait a sec"},
  imageCopied:{th:"✅ คัดลอกแล้ว",en:"✅ Copied"},
  imageSaved:{th:"✅ บันทึกแล้ว",en:"✅ Saved"},
  receiptTitle:{th:"ใบเสร็จหารค่าอาหาร",en:"Split Bill Receipt"},
  decimalMode:{th:"🌐 โหมดทศนิยม",en:"🌐 Decimal mode"},
  perPiece:{th:"/ชิ้น",en:"/pc"},
  beforeVat:{th:"ราคาก่อน VAT {v}%",en:"Before {v}% VAT"},
  vatLabel:{th:"VAT {v}%",en:"{v}% VAT"},
  grandTotal:{th:"รวมทั้งสิ้น",en:"Grand total"},
  transferBackTo:{th:"📲 โอนคืน {n}",en:"📲 Pay back {n}"},
  promptpayLabel:{th:"พร้อมเพย์",en:"PromptPay"},
  transferArrow:{th:"โอน →",en:"Pay →"},
  hostPaidFirst:{th:"🏠 {n} ออกเงินก่อน",en:"🏠 {n} paid first"},
  scanToPay:{th:"📲 สแกนโอนเงิน",en:"📲 Scan to pay"},

  // history
  pastMeals:{th:"มื้อที่ผ่านมา",en:"Past meals"},
  totalMeals:{th:"มื้อทั้งหมด",en:"meals total"},
  noMealsYet:{th:"ยังไม่มีมื้อไหนเลย",en:"No meals yet"},
  deleteMeal:{th:"ลบมื้อนี้",en:"Delete this meal"},
  undo:{th:"เลิกทำ",en:"Undo"},
  itemDeleted:{th:"ลบ \"{n}\" แล้ว",en:"Deleted \"{n}\""},
  mealDeleted:{th:"ลบมื้อนี้แล้ว",en:"Meal deleted"},
  noOneEatsWarning:{th:"⚠️ มี {n} เมนูที่ยังไม่มีใครกิน",en:"⚠️ {n} item(s) have no one eating them"},
  zeroPriceWarning:{th:"⚠️ มี {n} เมนูที่ยังไม่ใส่ราคา",en:"⚠️ {n} item(s) still have no price"},
  fixBeforeReceipt:{th:"กรุณาแก้ไขก่อนออกใบเสร็จนะ",en:"Please fix these before making the receipt"},
  gotIt:{th:"เข้าใจแล้ว",en:"Got it"},
  needAtLeastOneItem:{th:"ใส่เมนูอย่างน้อย 1 รายการก่อนนะ",en:"Add at least one item first"},
  groupSaved:{th:"⭐ บันทึก \"{n}\" แล้ว",en:"⭐ Saved \"{n}\""},

  // hdetail
  whoTransferred:{th:"✅ ใครโอนแล้ว?",en:"✅ Who's paid?"},
  remaining:{th:"ค้าง ฿{v}",en:"฿{v} left"},
  allDone:{th:"🎉 ครบแล้ว!",en:"🎉 All settled!"},
  copyMessage:{th:"📋 คัดลอกข้อความ",en:"📋 Copy message"},

  // debt simplify
  netDebtTitle:{th:"⚖️ สรุปหนี้รวม",en:"⚖️ Net Debt Summary"},
  netDebtSub:{th:"รวมทุกมื้อ หาทางโอนที่น้อยสุด",en:"All meals combined, fewest transfers"},
  allSettled:{th:"ทุกคนหักลบกันหมดแล้ว!",en:"Everyone's settled up!"},
  whoPaysWhom:{th:"💸 ใครโอนให้ใคร",en:"💸 Who pays whom"},
  netPerPerson:{th:"📊 ยอดสุทธิรายคน",en:"📊 Net balance per person"},
  willReceive:{th:"ได้รับ ฿{v}",en:"gets ฿{v}"},
  willPay:{th:"จ่าย ฿{v}",en:"pays ฿{v}"},
  evenSteven:{th:"พอดี",en:"even"},

  // recap
  monthlyRecap:{th:"📊 สรุปรายเดือน",en:"📊 Monthly Recap"},
  monthlyRecapSub:{th:"ย้อนหลัง 6 เดือน • แชร์การ์ดได้เลย",en:"Last 6 months • share the card"},
  noDataYet:{th:"ยังไม่มีข้อมูล",en:"No data yet"},
  thisMonth:{th:"สรุปเดือน",en:"Summary"},
  spentTotal:{th:"ใช้จ่ายไปทั้งหมด",en:"Total spent"},
  withFriends:{th:"กับ {n} เพื่อน • {c} มื้อ",en:"with {n} friends • {c} meals"},
  topMenu:{th:"เมนูยอดนิยม",en:"Top item"},
  timesCount:{th:"ครั้ง",en:"times"},
  ateMostOften:{th:"กินบ่อยสุด",en:"Most active"},
  mealsCount:{th:"มื้อ",en:"meals"},
  avgPerMeal:{th:"เฉลี่ย ฿{v}/มื้อ",en:"avg ฿{v}/meal"},

  // bond
  friendsTitle:{th:"💜 เพื่อนซี้",en:"💜 Friends"},
  friendsSub:{th:"นับจาก 30 วันล่าสุด",en:"Based on the last 30 days"},
  eatTogetherFirst:{th:"กินด้วยกันก่อนนะ",en:"Eat together first!"},
  mealsPerPerson:{th:"📊 มื้อต่อคน",en:"📊 Meals per person"},
  pairsWhoEat:{th:"👥 คู่ที่กินด้วยกัน",en:"👥 Pairs who eat together"},
  bondFire:{th:"🔥 ซี้มาก!",en:"🔥 Best buds!"},
  bondClose:{th:"😊 สนิท",en:"😊 Close"},
  bondOk:{th:"🙂 พอกัน",en:"🙂 Okay"},
  bondRare:{th:"👋 นานๆ ที",en:"👋 Rarely"},
  bondDistant:{th:"😶 ห่างเหิน",en:"😶 Distant"},

  // quick tags
  tagWater:{th:"น้ำเปล่า",en:"Water"},
  tagIce:{th:"น้ำแข็ง",en:"Ice"},
  tagBeer:{th:"เบียร์/เหล้า",en:"Beer/Liquor"},
  tagSharedDish:{th:"กับข้าวกลาง",en:"Shared dish"},
  tagSingleDish:{th:"จานเดี่ยว",en:"Single dish"},
  tagDessert:{th:"ของหวาน",en:"Dessert"},

  // misc
  defaultMealName:{th:"ค่าอาหารมื้อนี้",en:"This meal"},
  thankYou:{th:"ขอบคุณทุกคนนะครับ/ค่ะ 🙏",en:"Thanks everyone! 🙏"},
};

function tFn(lang){
  return (key, vars)=>{
    const entry=DICT[key];
    if(!entry)return key;
    let s=entry[lang]||entry.th;
    if(vars){
      Object.entries(vars).forEach(([k,v])=>{ s=s.replace(`{${k}}`,v); });
    }
    return s;
  };
}



// ══════════════════════════════════════════════════════════════════════════
// DESIGN TOKENS — "เรียบหรู เด็ก 7 ขวบใช้ได้"
// ══════════════════════════════════════════════════════════════════════════
const V={L:"l",H:"h",SU:"su",SE:"se",SM:"sm",HI:"hi",HD:"hd",B:"b",RC:"rc",DS:"ds"};

const T={
  cream:"#FFFBF5",     // พื้นหลังหลัก
  card:"#FFFFFF",      // การ์ด
  ink:"#3D2B1F",        // ตัวอักษรหลัก น้ำตาลเข้ม
  inkSoft:"#8A7866",    // ตัวอักษรรอง
  line:"#F0E4D3",       // เส้นขอบอ่อน
  lineStrong:"#E3D2BC", // เส้นขอบเข้มขึ้น
  terracotta:"#C8845E", // ปุ่มหลัก / accent
  terracottaDeep:"#A8663F",
  olive:"#7A9B76",      // เขียว = เงิน/สำเร็จ
  oliveDeep:"#5C7D58",
  gold:"#E8C468",       // เหลือง = เตือน/VAT
  goldDeep:"#C9A03E",
  blue:"#7B9BC4",       // ฟ้า = ข้อมูล
  red:"#D08070",        // แดงอ่อน = ลบ/เตือน
};

const S={
  page:{minHeight:"100vh",background:T.cream,fontFamily:"'SF Pro Rounded',system-ui,-apple-system,'Segoe UI',sans-serif",color:T.ink,maxWidth:430,margin:"0 auto"},

  hdr:{background:T.card,borderBottom:`2px solid ${T.line}`,padding:"16px 18px",display:"flex",alignItems:"center",gap:12,position:"sticky",top:0,zIndex:20},

  body:{padding:"18px 16px 100px"},

  h1:{fontSize:24,fontWeight:800,color:T.ink,margin:"0 0 6px",letterSpacing:"-0.01em"},
  h2:{fontSize:20,fontWeight:800,color:T.ink,margin:"0 0 4px"},
  sub:{fontSize:15,color:T.inkSoft,margin:"0 0 20px",lineHeight:1.5},

  // ปุ่มใหญ่ — ขั้นต่ำ 56px สูง กดง่ายด้วยนิ้วเด็ก
  btnBig:{width:"100%",padding:"18px",background:T.terracotta,border:"none",borderRadius:20,color:"#fff",fontSize:18,fontWeight:800,cursor:"pointer",boxShadow:`0 4px 0 ${T.terracottaDeep}`,display:"flex",alignItems:"center",justifyContent:"center",gap:10,transition:"transform 0.1s"},
  btnBigGreen:{width:"100%",padding:"18px",background:T.olive,border:"none",borderRadius:20,color:"#fff",fontSize:18,fontWeight:800,cursor:"pointer",boxShadow:`0 4px 0 ${T.oliveDeep}`,display:"flex",alignItems:"center",justifyContent:"center",gap:10},
  btnGhost:{width:"100%",padding:"16px",background:T.card,border:`2.5px solid ${T.line}`,borderRadius:18,color:T.ink,fontSize:16,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:10},

  inp:{background:T.cream,border:`2.5px solid ${T.line}`,borderRadius:14,color:T.ink,fontSize:17,fontWeight:600,padding:"14px 16px",outline:"none",width:"100%",boxSizing:"border-box"},

  card:{background:T.card,border:`2px solid ${T.line}`,borderRadius:20,padding:"18px"},

  err:{background:"#FBEEEA",border:`2px solid ${T.red}`,borderRadius:16,padding:"14px 16px",fontSize:15,color:"#A85245",marginBottom:14,fontWeight:600},
  ok:{background:"#EFF5ED",border:`2px solid ${T.olive}`,borderRadius:16,padding:"14px 16px",fontSize:15,color:T.oliveDeep,marginBottom:14,fontWeight:600},

  // ตัวเลขยักษ์สำหรับยอดเงิน
  bigNumber:{fontSize:40,fontWeight:800,letterSpacing:"-0.02em"},
};

function FaceAvatar({idx,size=44,host=false}){
  const emoji=FACES[idx%FACES.length];
  const bg=FACE_COLORS[idx%FACE_COLORS.length];
  return(
    <div style={{
      width:size,height:size,borderRadius:"50%",background:bg,
      display:"flex",alignItems:"center",justifyContent:"center",
      fontSize:size*0.55,flexShrink:0,
      border:host?`3px solid ${T.gold}`:"none",
      boxShadow:host?`0 0 0 3px ${T.card}, 0 2px 8px rgba(0,0,0,0.15)`:"0 2px 6px rgba(0,0,0,0.1)",
      position:"relative"
    }}>
      {emoji}
      {host&&<div style={{position:"absolute",bottom:-4,right:-4,width:18,height:18,borderRadius:"50%",background:T.gold,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,border:`2px solid ${T.card}`}}>👑</div>}
    </div>
  );
}

function BBar({pct,col}){return <div style={{background:T.line,borderRadius:20,height:12,overflow:"hidden",flex:1}}><div style={{width:pct+"%",height:"100%",background:col,borderRadius:20,transition:"width 0.6s"}}/></div>;}

// ── Toast (undo / success feedback) ───────────────────────────────────────────
function Toast({toast,onUndo,onDismiss}){
  if(!toast)return null;
  return(
    <>
      <style>{`@keyframes toastIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}`}</style>
      <div style={{position:"fixed",left:0,right:0,bottom:24,display:"flex",justifyContent:"center",zIndex:80,maxWidth:430,margin:"0 auto",padding:"0 16px",pointerEvents:"none"}}>
        <div style={{pointerEvents:"auto",background:T.ink,color:"#fff",borderRadius:16,padding:"12px 12px 12px 18px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 8px 24px rgba(0,0,0,0.25)",width:"100%",maxWidth:380,animation:"toastIn 0.25s ease-out"}}>
          <span style={{fontSize:14,fontWeight:600,flex:1}}>{toast.msg}</span>
          {toast.onUndoAction&&(
            <button onClick={onUndo} style={{background:"rgba(255,255,255,0.15)",border:"none",borderRadius:10,color:"#fff",fontSize:13,fontWeight:800,padding:"8px 14px",cursor:"pointer",flexShrink:0}}>
              {toast.undoLabel}
            </button>
          )}
          <button onClick={onDismiss} style={{background:"transparent",border:"none",color:"rgba(255,255,255,0.6)",fontSize:18,cursor:"pointer",flexShrink:0,padding:"0 2px"}}>✕</button>
        </div>
      </div>
    </>
  );
}

// ── ExportButtons ─────────────────────────────────────────────────────────────
function ExportBtns({rRef,lang="th"}){  const t=tFn(lang);
  const [st,setSt]=useState("i");
  const go=async dl=>{
    if(!rRef.current)return;setSt("ld");
    try{const r=await exportImg(rRef.current,dl);setSt(r);setTimeout(()=>setSt("i"),2500);}
    catch{setSt("e");setTimeout(()=>setSt("i"),2500);}
  };
  return(
    <div style={{display:"flex",gap:10,marginBottom:12}}>
      <button onClick={()=>go(false)} disabled={st==="ld"}
        style={{flex:1,padding:"14px 0",background:T.card,border:`2.5px solid ${st==="cp"?T.olive:T.blue}`,borderRadius:16,color:st==="cp"?T.oliveDeep:T.blue,fontSize:15,fontWeight:700,cursor:"pointer"}}>
{st==="cp"?t("imageCopied"):st==="ld"?t("waitASec"):t("copyImage")}
      </button>
      <button onClick={()=>go(true)} disabled={st==="ld"}
        style={{flex:1,padding:"14px 0",background:T.card,border:`2.5px solid ${T.olive}`,borderRadius:16,color:T.oliveDeep,fontSize:15,fontWeight:700,cursor:"pointer"}}>
{st==="dl"?t("imageSaved"):st==="ld"?t("waitASec"):t("saveImage")}
      </button>
    </div>
  );
}

// ── ReceiptCard ───────────────────────────────────────────────────────────────
function RCard({rec,dn,qr,phone,rnd=true,rRef,lang="th"}){  const t=tFn(lang);
  const ns=dn||rec.names;
  const r=rec.rnd!==undefined?rec.rnd:rnd;
  const ow=owed(ns,rec.totals||rec.personTotals);
  const f=v=>fmt(v,r);
  return(
    <div ref={rRef} style={{background:"#fff",borderRadius:24,padding:"24px 20px",color:T.ink,border:`2px solid ${T.line}`}}>
      <div style={{textAlign:"center",marginBottom:18}}>
        <div style={{fontSize:36}}>🍜</div>
        <div style={{fontWeight:800,fontSize:20,marginTop:4}}>{t("receiptTitle")}</div>
        <div style={{fontSize:13,color:T.inkSoft,marginTop:6}}>{fmtDate(new Date(rec.date),lang)}</div>
        {!r&&<div style={{fontSize:12,color:T.blue,marginTop:4,fontWeight:700}}>{t("decimalMode")}</div>}
      </div>
      <div style={{borderTop:`2px dashed ${T.line}`,padding:"16px 0",marginBottom:14}}>
        {rec.items.map((it,ii)=>{
          const tot=it.price*(it.qty||1);
          const sh=splitAmt(tot,it.eaters.length,r);
          return(
            <div key={ii} style={{marginBottom:12}}>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:16,fontWeight:700}}>
                <span>{it.name}{(it.qty||1)>1?` x${it.qty}`:""}</span><span>฿{tot}</span>
              </div>
              <div style={{fontSize:12,color:T.inkSoft,marginTop:2}}>
                {(it.qty||1)>1&&<span style={{color:T.goldDeep,fontWeight:600}}>฿{it.price}{t("perPiece")} • </span>}
                {it.eaters.map((e,i)=>`${ns[e]} ฿${f(sh[i])}`).join(" • ")}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{paddingTop:10,borderTop:`2px solid ${T.line}`,marginBottom:16}}>
        {rec.vat>0&&(
          <div style={{display:"flex",justifyContent:"space-between",fontSize:13,color:T.inkSoft,marginBottom:4,fontWeight:600}}>
            <span>{t("beforeVat",{v:rec.vat})}</span>
            <span>฿{r?Math.round(rec.grandTotal-(rec.vatAmt||0)):(rec.grandTotal-(rec.vatAmt||0)).toFixed(2)}</span>
          </div>
        )}
        {rec.vat>0&&(
          <div style={{display:"flex",justifyContent:"space-between",fontSize:13,color:T.goldDeep,marginBottom:8,fontWeight:600}}>
            <span>{t("vatLabel",{v:rec.vat})}</span>
            <span>฿{r?Math.round(rec.vatAmt||0):(rec.vatAmt||0).toFixed(2)}</span>
          </div>
        )}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
          <span style={{fontSize:17,fontWeight:700}}>{t("grandTotal")}</span>
          <span style={{...S.bigNumber,color:T.terracotta}}>฿{rec.grandTotal}</span>
        </div>
      </div>
      {ow.length>0&&(
        <div style={{background:"#FFF8EC",border:`2px solid ${T.gold}`,borderRadius:18,padding:"16px",marginBottom:16}}>
          <div style={{fontSize:14,color:T.goldDeep,fontWeight:800,marginBottom:10}}>{t("transferBackTo",{n:ns[0]})}{phone?` ${t("promptpayLabel")}: ${phone}`:""}</div>
          {ow.map((o,i)=>(
            <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:i<ow.length-1?10:0,gap:10}}>
              <span style={{fontSize:15,color:T.ink,fontWeight:700,flex:1}}>• {o.n}</span>
              <span style={{fontSize:18,fontWeight:800,color:T.goldDeep}}>฿{f(o.a)}</span>
              {phone&&(
                <button onClick={()=>openPromptPay(phone,Math.round(o.a))}
                  style={{padding:"8px 14px",background:T.terracotta,border:"none",borderRadius:12,color:"#fff",fontSize:13,fontWeight:800,cursor:"pointer",flexShrink:0}}>
                  {t("transferArrow")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div style={{background:"#F0F7EE",border:`2px solid ${T.olive}`,borderRadius:18,padding:"14px 16px",marginBottom:16,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:14,color:T.oliveDeep,fontWeight:700}}>{t("hostPaidFirst",{n:ns[0]})}</span>
        <span style={{fontSize:18,fontWeight:800,color:T.oliveDeep}}>฿{f((rec.totals||rec.personTotals)[0])}</span>
      </div>
      {qr&&(
        <div style={{borderTop:`2px dashed ${T.line}`,paddingTop:18,textAlign:"center"}}>
          <div style={{fontSize:14,color:T.inkSoft,fontWeight:700,marginBottom:6}}>{t("scanToPay")}</div>
          {phone&&<div style={{fontSize:13,color:T.inkSoft,marginBottom:12}}>{t("promptpayLabel")}: {phone}</div>}
          <img src={qr} alt="QR" style={{width:190,height:190,objectFit:"contain",borderRadius:16,border:`2px solid ${T.line}`,background:"#fff",padding:8}}/>
        </div>
      )}
    </div>
  );
}

// ── RecapCard (Shareable Monthly Summary) ──────────────────────────────────────
function RecapCard({m,lang="th"}){  const t=tFn(lang);
  const ref=useRef(null);
  const [st,setSt]=useState("i");
  const ti=Object.entries(m.items).sort((a,b)=>b[1]-a[1])[0];
  const tp=Object.entries(m.ppl).sort((a,b)=>b[1]-a[1])[0];
  const peopleCount=Object.keys(m.ppl).length;

  const go=async dl=>{
    if(!ref.current)return;setSt("ld");
    try{const r=await exportImg(ref.current,dl);setSt(r);setTimeout(()=>setSt("i"),2500);}
    catch{setSt("e");setTimeout(()=>setSt("i"),2500);}
  };

  return(
    <div style={{marginBottom:16}}>
      <div ref={ref} style={{
        background:`linear-gradient(135deg,${T.terracotta} 0%,${T.terracottaDeep} 100%)`,
        borderRadius:24,padding:"26px 22px",color:"#fff",position:"relative",overflow:"hidden"
      }}>
        <div style={{position:"absolute",top:-30,right:-30,width:130,height:130,borderRadius:"50%",background:"rgba(255,255,255,0.1)"}}/>
        <div style={{position:"absolute",bottom:-40,left:-20,width:110,height:110,borderRadius:"50%",background:"rgba(255,255,255,0.08)"}}/>

        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20,position:"relative"}}>
          <div>
            <div style={{fontSize:12,opacity:0.85,fontWeight:700,letterSpacing:"0.04em"}}>{t("thisMonth")}</div>
            <div style={{fontSize:22,fontWeight:800}}>{m.lbl}</div>
          </div>
          <div style={{fontSize:30}}>☕</div>
        </div>

        <div style={{marginBottom:18,position:"relative"}}>
          <div style={{fontSize:13,opacity:0.8,marginBottom:2}}>{t("spentTotal")}</div>
          <div style={{fontSize:38,fontWeight:800}}>฿{m.tot.toLocaleString()}</div>
          <div style={{fontSize:13,opacity:0.9,marginTop:4}}>{t("withFriends",{n:peopleCount,c:m.cnt})} {m.cnt>=8?"🔥":""}</div>
        </div>

        <div style={{display:"flex",gap:10,position:"relative"}}>
          {ti&&(
            <div style={{flex:1,background:"rgba(255,255,255,0.16)",borderRadius:14,padding:"12px 14px"}}>
              <div style={{fontSize:11,opacity:0.75}}>{t("topMenu")}</div>
              <div style={{fontSize:15,fontWeight:700,marginTop:3}}>{ti[0]}</div>
              <div style={{fontSize:11,opacity:0.75}}>{ti[1]} {t("timesCount")}</div>
            </div>
          )}
          {tp&&(
            <div style={{flex:1,background:"rgba(255,255,255,0.16)",borderRadius:14,padding:"12px 14px"}}>
              <div style={{fontSize:11,opacity:0.75}}>{t("ateMostOften")}</div>
              <div style={{fontSize:15,fontWeight:700,marginTop:3}}>{tp[0]}</div>
              <div style={{fontSize:11,opacity:0.75}}>{tp[1]} {t("mealsCount")}</div>
            </div>
          )}
        </div>

        <div style={{marginTop:18,paddingTop:14,borderTop:"2px solid rgba(255,255,255,0.25)",display:"flex",justifyContent:"space-between",alignItems:"center",position:"relative"}}>
          <div style={{fontSize:12,opacity:0.75}}>{t("avgPerMeal",{v:Math.round(m.tot/m.cnt).toLocaleString()})}</div>
          <div style={{fontSize:12,fontWeight:700,opacity:0.9}}>{t("appName")}</div>
        </div>
      </div>

      <div style={{display:"flex",gap:10,marginTop:10}}>
        <button onClick={()=>go(false)} disabled={st==="ld"}
          style={{flex:1,padding:"12px 0",background:T.card,border:`2px solid ${st==="cp"?T.olive:T.line}`,borderRadius:14,color:st==="cp"?T.oliveDeep:T.inkSoft,fontSize:13,fontWeight:700,cursor:"pointer"}}>
{st==="cp"?t("imageCopied"):st==="ld"?t("waitASec"):t("copyImage")}
        </button>
        <button onClick={()=>go(true)} disabled={st==="ld"}
          style={{flex:1,padding:"12px 0",background:T.card,border:`2px solid ${T.line}`,borderRadius:14,color:T.inkSoft,fontSize:13,fontWeight:700,cursor:"pointer"}}>
{st==="dl"?t("imageSaved"):st==="ld"?t("waitASec"):t("saveImage")}
        </button>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App(){
  const iu=getSess(),iuser=iu?getUsers()[iu]:null;
  const [uid,setUid]=useState(iu);
  const [lang,setLangState]=useState(()=>getLang());
  const t=tFn(lang);
  const toggleLang=()=>{
    const n=lang==="th"?"en":"th";
    setLang(n);setLangState(n);
    const tNew=tFn(n);
    setItems(p=>p.map(it=>it.tagKey?{...it,name:tNew(it.tagKey)}:it));
  };
  const [user,setUser]=useState(iuser);
  const [guest,setGuest]=useState(!iu);
  const [view,setView]=useState(iu?V.H:V.L);

  // auth
  const [aMode,setAMode]=useState("in");
  const [aN,setAN]=useState(""); const [aU,setAU]=useState(""); const [aP,setAP]=useState("");
  const [aErr,setAErr]=useState(""); const [aOk,setAOk]=useState(""); const [sP,setSP]=useState(false);

  // meal
  const [np,setNP]=useState(2);
  const [names,setNames]=useState(["",""]);
  const [items,setItems]=useState([]);
  const [err,setErr]=useState("");
  const [copied,setCopied]=useState(false);
  const [mDate]=useState(new Date());
  const [hist,setHist]=useState(()=>getMeals(iu));
  const [dIdx,setDIdx]=useState(null);

  // host
  const [qr,setQR]=useState(()=>getQR(iu));
  const [phone,setPhone]=useState(()=>getPhone(iu));

  // squads
  const [squads,setSquads]=useState(()=>getSquads(iu));
  const [sName,setSName]=useState(""); const [showSS,setShowSS]=useState(false);

  // rounding
  const [rnd,setRnd]=useState(()=>lg(K.rnd)!==false);
  const togRnd=()=>setRnd(v=>{const n=!v;ls(K.rnd,n);return n;});

  // quick split
  const [showQS,setShowQS]=useState(false);
  const [qsAmt,setQsAmt]=useState("");

  // VAT
  const [vat,setVat]=useState(0);

  // paid
  const [paidMap,setPaidMap]=useState({});

  // toast / undo
  const [toast,setToast]=useState(null);
  const toastTimer=useRef(null);
  const showToast=(msg,undoLabel,onUndoAction)=>{
    if(toastTimer.current)clearTimeout(toastTimer.current);
    setToast({msg,undoLabel,onUndoAction});
    toastTimer.current=setTimeout(()=>setToast(null),4000);
  };
  const dismissToast=()=>{if(toastTimer.current)clearTimeout(toastTimer.current);setToast(null);};
  const doUndo=()=>{if(toast?.onUndoAction)toast.onUndoAction();dismissToast();};

  // invite link
  const [inviteLink,setInviteLink]=useState("");
  const [linkCopied,setLinkCopied]=useState(false);
  const [importBanner,setImportBanner]=useState(null);

  // refs
  const qrR=useRef(),rcptR=useRef(),hdRef=useRef();
  const priceRefs=useRef({});
  const restoreRef=useRef();
  const dn=names.map((n,i)=>n.trim()||`${t("friendPlaceholder")} ${i+1}`);
  const eu=uid||null;

  // ── Invite Link: ตรวจ URL hash ตอนเปิดแอปครั้งแรก ──────────────────────────
  const checkedHash=useRef(false);
  if(!checkedHash.current){
    checkedHash.current=true;
    const decoded=decodeInviteLink(window.location.hash);
    if(decoded&&decoded.names?.length){
      setImportBanner(decoded);
    }
  }
  const genInviteLink=()=>{
    const link=encodeInviteLink(dn,items,vat,rnd);
    setInviteLink(link);
  };
  const copyInviteLink=()=>{
    navigator.clipboard.writeText(inviteLink).then(()=>{setLinkCopied(true);setTimeout(()=>setLinkCopied(false),2000);});
  };
  const applyImport=()=>{
    if(!importBanner)return;
    const{names:inNames,items:inItems,vat:inVat,rnd:inRnd}=importBanner;
    const c=inNames.length;
    setNP(c);setNames([...inNames]);
    setItems(inItems.map(it=>({id:Date.now()+Math.random(),name:it.n,price:it.p,qty:it.q,eaters:it.e,tagKey:it.tk||null})));
    setVat(inVat||0);
    if(inRnd!==undefined)setRnd(inRnd);
    setImportBanner(null);
    window.history.replaceState(null,"",window.location.pathname);
    setView(V.SE);
  };
  const dismissImport=()=>{
    setImportBanner(null);
    window.history.replaceState(null,"",window.location.pathname);
  };

  // backup/restore
  const doBackup=()=>{
    const data={version:1,exportedAt:new Date().toISOString(),user:user,meals:hist,squads:squads,phone:phone};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download=`harnkhaokao_backup_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
  };
  const doRestore=e=>{
    const file=e.target.files[0];if(!file)return;
    const r=new FileReader();
    r.onload=ev=>{
      try{
        const data=JSON.parse(ev.target.result);
        if(!data.version||!data.meals)throw new Error(t("invalidFile"));
        if(!window.confirm(t("confirmRestore",{n:data.meals.length})))return;
        saveMeals(eu,data.meals);setHist(data.meals);
        if(data.squads){saveSquads(eu,data.squads);setSquads(data.squads);}
        if(data.phone){savePhone(eu,data.phone);setPhone(data.phone);}
        alert(t("restoreSuccess",{n:data.meals.length}));
      }catch(err){alert(t("restoreFail")+err.message);}
    };
    r.readAsText(file);
    e.target.value="";
  };

  // auth funcs
  const doGuest=()=>{setGuest(true);setUid(null);setUser({name:t("hostDefaultName")});setHist(getMeals(null));setQR(getQR(null));setPhone(getPhone(null));setSquads(getSquads(null));setPaidMap({});setView(V.H);};
  const doLogin=()=>{
    setAErr("");setAOk("");
    if(!aU.trim()||!aP.trim()){setAErr(t("fillAllFields"));return;}
    const users=getUsers();
    const f=Object.entries(users).find(([,u])=>u.username===aU.trim()&&u.password===aP);
    if(!f){setAErr(t("wrongLogin"));return;}
    const [id,ud]=f;setUid(id);setUser(ud);setGuest(false);setSess(id);
    setHist(getMeals(id));setQR(getQR(id));setPhone(getPhone(id));setSquads(getSquads(id));setPaidMap({});setView(V.H);
  };
  const doReg=()=>{
    setAErr("");setAOk("");
    if(!aN.trim()||!aU.trim()||!aP.trim()){setAErr(t("fillAllFields"));return;}
    if(aP.length<4){setAErr(t("passTooShort"));return;}
    const users=getUsers();
    if(Object.values(users).some(u=>u.username===aU.trim())){setAErr(t("usernameTaken"));return;}
    const id="u_"+Date.now();saveUser(id,{name:aN.trim(),username:aU.trim(),password:aP});
    setAOk(t("signUpSuccess"));setAMode("in");setAN("");setAP("");
  };
  const doOut=()=>{clrSess();setUid(null);setUser(null);setGuest(true);setHist([]);setQR("");setPhone("");setSquads([]);setItems([]);setAU("");setAP("");setAErr("");setAOk("");setPaidMap({});setView(V.L);};

  // people
  const chN=n=>{const c=Math.max(1,Math.min(20,n));setNP(c);setNames(p=>{const a=[...p];while(a.length<c)a.push("");return a.slice(0,c);});setItems(p=>p.map(it=>({...it,eaters:it.eaters.filter(e=>e<c)})));};

  // squads
  const saveSq=()=>{if(!sName.trim())return;const s=[{id:Date.now(),name:sName.trim(),members:dn},...squads].slice(0,10);setSquads(s);saveSquads(eu,s);setSName("");setShowSS(false);showToast(t("groupSaved",{n:s[0].name}),null,null);};
  const loadSq=sq=>{const c=sq.members.length;setNP(c);setNames([...sq.members]);setItems(p=>p.map(it=>({...it,eaters:it.eaters.filter(e=>e<c)})));};
  const delSq=id=>{const s=squads.filter(q=>q.id!==id);setSquads(s);saveSquads(eu,s);};

  // items
  const mk=(n="",p=0,q=1)=>({id:Date.now()+Math.random(),name:n,price:p,qty:q,eaters:Array.from({length:np},(_,i)=>i)});
  const addBlank=()=>{setItems(p=>[...p,mk()]);if(view!==V.SE)setView(V.SE);};
  const uN=(id,v)=>setItems(p=>p.map(i=>i.id===id?{...i,name:v,tagKey:null}:i));
  const uTag=(id,key,label)=>setItems(p=>p.map(i=>i.id===id?{...i,name:label,tagKey:key}:i));
  const uP=(id,v)=>setItems(p=>p.map(i=>i.id===id?{...i,price:Math.max(0,parseInt(v)||0)}:i));
  const uQ=(id,v)=>setItems(p=>p.map(i=>i.id===id?{...i,qty:Math.max(1,parseInt(v)||1)}:i));
  const del=(id)=>{
    const removed=items.find(i=>i.id===id);
    setItems(p=>p.filter(i=>i.id!==id));
    if(removed)showToast(t("itemDeleted",{n:removed.name||t("itemNamePlaceholder")}),t("undo"),()=>setItems(p=>[...p,removed]));
  };
  const togE=(iid,pi)=>setItems(p=>p.map(it=>{if(it.id!==iid)return it;const has=it.eaters.includes(pi);const nx=has?it.eaters.filter(e=>e!==pi):[...it.eaters,pi];return{...it,eaters:nx.length?nx:it.eaters};}));
  const togAll=(iid)=>setItems(p=>p.map(it=>{if(it.id!==iid)return it;const all=Array.from({length:np},(_,i)=>i);return{...it,eaters:it.eaters.length===np?[it.eaters[0]]:all};}));

  // quick split
  const doQS=()=>{
    const total=Math.max(0,parseInt(qsAmt)||0);if(!total)return;
    setItems([{id:Date.now(),name:t("defaultMealName"),price:total,qty:1,eaters:Array.from({length:np},(_,i)=>i)}]);
    setShowQS(false);setQsAmt("");
  };

  // calc
  const gTotal=items.reduce((s,i)=>s+i.price*(i.qty||1),0);
  const pTotals=calcTotals(items,np,rnd);

  // save
  const goSum=()=>{
    if(items.length===0)return;
    const noEaters=items.filter(it=>it.eaters.length===0);
    const zeroPrice=items.filter(it=>!it.price||it.price<=0);
    if(noEaters.length>0||zeroPrice.length>0)return; // ปุ่มจะถูก disable ไว้แล้ว แต่ป้องกันซ้ำ
    const vatAmt=rnd?Math.round(gTotal-gTotal/(1+vat/100)):parseFloat((gTotal-gTotal/(1+vat/100)).toFixed(2));
    const rec={id:Date.now(),date:mDate.toISOString(),names:dn,items:items.map(it=>({...it})),grandTotal:gTotal,personTotals:pTotals,rnd,vat,vatAmt:vat>0?vatAmt:0};
    const next=[rec,...hist].slice(0,100);setHist(next);saveMeals(eu,next);setView(V.SM);
  };
  const delH=id=>{
    const removed=hist.find(h=>h.id===id);
    const removedPaid=getPaid(id);
    const next=hist.filter(h=>h.id!==id);setHist(next);saveMeals(eu,next);
    if(!removed)return;
    showToast(t("mealDeleted"),t("undo"),()=>{
      setHist(p=>{const restored=[removed,...p];saveMeals(eu,restored);return restored;});
      if(Object.keys(removedPaid).length){savePaid(id,removedPaid);setPaidMap(p=>({...p,[id]:removedPaid}));}
    });
    // ลบสถานะจ่ายจริงเมื่อ toast หมดเวลาแล้ว (ไม่ undo) — กันลบทันทีก่อน undo ทำงานไม่ได้
    setTimeout(()=>{
      try{localStorage.removeItem(K.pd(id));}catch{}
      setPaidMap(p=>{const{[id]:_,...rest}=p;return rest;});
    },4100);
  };
  const reset=()=>{setItems([]);setErr("");setCopied(false);setVat(0);setView(V.H);};

  // host
  const hQR=file=>{if(!file)return;const r=new FileReader();r.onload=e=>{const d=e.target.result;setQR(d);saveQR(eu,d);};r.readAsDataURL(file);};
  const rmQR=()=>{setQR("");saveQR(eu,"");};
  const hPhone=v=>{setPhone(v);savePhone(eu,v);};

  // copy text
  const buildTxt=rec=>{
    const ns=rec.names,r=rec.rnd!==undefined?rec.rnd:true;
    const f=v=>fmt(v,r);
    const ow=owed(ns,rec.personTotals||rec.totals||[]);
    const vatLine=rec.vat>0?(lang==="en"?`\nVAT ${rec.vat}% included 🧾`:`\nรวม VAT ${rec.vat}% แล้ว 🧾`):"";
    const isEN=lang==="en";
    const lines=[
      `🍜 ${isEN?"Split Bill":"หารค่าอาหาร"} — ${fmtDate(new Date(rec.date),lang)}`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `${isEN?"Total":"ยอดรวมทั้งหมด"}  ฿${rec.grandTotal}${vatLine}`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `${isEN?"Pay back":"รายการโอนคืน"} ${ns[0]}`,
      ...ow.map((o,i)=>`  ${i+1}. ${o.n.padEnd(10)}  ฿${f(o.a)}`),
      `━━━━━━━━━━━━━━━━━━━━━`,
      phone ? `${isEN?"PromptPay":"พร้อมเพย์"}: ${phone}` : `${isEN?"Pay to":"โอนคืน"}: ${ns[0]}`,
      `─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─`,
      `${ns[0]} ${isEN?"paid first":"ออกเงินก่อน"}  ฿${f((rec.personTotals||rec.totals||[])[0])}`,
      `\n${t("thankYou")}`,
    ];
    return lines.join("\n");
  };
  const copyTxt=rec=>{navigator.clipboard.writeText(buildTxt(rec)).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2000);});};

  // paid
  const togPaid=(mId,n)=>{const c=getPaid(mId),nx={...c,[n]:!c[n]};savePaid(mId,nx);setPaidMap(p=>({...p,[mId]:nx}));};
  const getPM=mId=>paidMap[mId]||getPaid(mId);

  // nav
  const back=()=>{
    const m={[V.HD]:V.HI,[V.SM]:V.SE,[V.SE]:V.SU,[V.B]:V.HI,[V.RC]:V.HI,[V.DS]:V.HI};
    setView(m[view]||V.H);
  };
  const mo=recap(hist,lang);

  // ── render ────────────────────────────────────────────────────────────────
  return(
    <div style={S.page}>

      {/* HEADER */}
      {view!==V.L&&(
        <div style={S.hdr}>
          {(view===V.H||view===V.HI)?(
            <>
              <FaceAvatar idx={0} size={40} host/>
              <div style={{flex:1}}>
                <div style={{fontWeight:800,fontSize:16,color:T.ink}}>{user?.name||t("hostDefaultName")}</div>
                {guest&&<div style={{fontSize:11,color:T.inkSoft}}>{t("tryMode")}</div>}
              </div>
              <button onClick={()=>setView(view===V.HI?V.H:V.HI)}
                style={{background:view===V.HI?T.terracotta:T.cream,border:`2px solid ${view===V.HI?T.terracotta:T.line}`,borderRadius:14,color:view===V.HI?"#fff":T.ink,fontSize:14,fontWeight:700,padding:"10px 14px",cursor:"pointer"}}>
                {view===V.HI?t("closeIt"):`🕐 ${hist.length>0?hist.length:""}`}
              </button>
            </>
          ):(
            <>
              <button onClick={back} style={{background:T.cream,border:`2px solid ${T.line}`,borderRadius:14,color:T.ink,fontSize:20,cursor:"pointer",width:44,height:44,display:"flex",alignItems:"center",justifyContent:"center"}}>←</button>
              <span style={{fontWeight:800,fontSize:17,flex:1}}>
                {view===V.SU?t("titleSetup"):view===V.SE?t("titleSelect"):view===V.SM?t("titleSummary"):view===V.B?t("titleBond"):view===V.RC?t("titleRecap"):view===V.DS?t("titleDebt"):t("titleDetail")}
              </span>
              {view===V.SE&&(
                <button onClick={togRnd} style={{background:rnd?"#F0F7EE":"#EEF3FA",border:`2px solid ${rnd?T.olive:T.blue}`,borderRadius:12,color:rnd?T.oliveDeep:T.blue,fontSize:12,padding:"8px 10px",cursor:"pointer",fontWeight:700}}>
                  {rnd?t("roundingThai"):t("roundingDecimal")}
                </button>
              )}
            </>
          )}
        </div>
      )}

      <div style={S.body}>

        {/* IMPORT BANNER */}
        {importBanner&&(
          <div style={{background:"#FFF8EC",border:`3px solid ${T.gold}`,borderRadius:20,padding:"18px",marginBottom:18}}>
            <div style={{fontSize:16,fontWeight:800,color:T.goldDeep,marginBottom:8}}>{t("inviteFound")}</div>
            <div style={{fontSize:14,color:T.ink,marginBottom:14}}>
              {importBanner.names.join(", ")} • {importBanner.items.length} {t("itemsCount")}
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={applyImport} style={{flex:1,padding:"12px 0",background:T.terracotta,border:"none",borderRadius:14,color:"#fff",fontSize:15,fontWeight:800,cursor:"pointer"}}>{t("joinNow")}</button>
              <button onClick={dismissImport} style={{padding:"12px 18px",background:"transparent",border:`2px solid ${T.line}`,borderRadius:14,color:T.inkSoft,fontSize:14,cursor:"pointer"}}>{t("closeBanner")}</button>
            </div>
          </div>
        )}

        {/* ════ LOGIN ════ */}
        {view===V.L&&(
          <div style={{paddingTop:48}}>
            <div style={{textAlign:"center",marginBottom:36}}>
              <div style={{fontSize:64,marginBottom:12}}>☕</div>
              <div style={{fontSize:28,fontWeight:800,color:T.ink}}>{t("appName")}</div>
              <div style={{fontSize:15,color:T.inkSoft,marginTop:8}}>{t("appTag")}</div>
            </div>
            <div style={{display:"flex",background:T.line,borderRadius:18,padding:5,marginBottom:24}}>
              {["in","reg"].map(m=>(
                <button key={m} onClick={()=>{setAMode(m);setAErr("");setAOk("");}}
                  style={{flex:1,padding:"14px",border:"none",borderRadius:14,cursor:"pointer",fontWeight:700,fontSize:15,background:aMode===m?T.terracotta:"transparent",color:aMode===m?"#fff":T.inkSoft}}>
                  {m==="in"?t("login"):t("register")}
                </button>
              ))}
            </div>
            {aErr&&<div style={S.err}>⚠️ {aErr}</div>}
            {aOk&&<div style={S.ok}>✅ {aOk}</div>}
            <div style={{display:"flex",flexDirection:"column",gap:12,marginBottom:18}}>
              {aMode==="reg"&&<input value={aN} onChange={e=>setAN(e.target.value)} placeholder={t("myName")} style={S.inp}/>}
              <input value={aU} onChange={e=>setAU(e.target.value)} placeholder={t("username")} style={S.inp} autoCapitalize="none"/>
              <div style={{position:"relative"}}>
                <input value={aP} onChange={e=>setAP(e.target.value)} placeholder={t("password")} type={sP?"text":"password"} style={{...S.inp,paddingRight:50}} onKeyDown={e=>e.key==="Enter"&&(aMode==="in"?doLogin():doReg())}/>
                <button onClick={()=>setSP(p=>!p)} style={{position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",background:"transparent",border:"none",color:T.inkSoft,cursor:"pointer",fontSize:20}}>{sP?"🙈":"👁️"}</button>
              </div>
            </div>
            <button onClick={aMode==="in"?doLogin:doReg} style={S.btnBig}>{aMode==="in"?t("login"):t("signUpNow")} →</button>
            <button onClick={doGuest} style={{...S.btnGhost,marginTop:12}}>{t("tryFirst")}</button>
          </div>
        )}

        {/* ════ HOME ════ */}
        {view===V.H&&(
          <div>
            <div style={{position:"relative",textAlign:"center",padding:"20px 0 24px"}}>
              <button onClick={toggleLang} style={{position:"absolute",top:0,right:0,background:T.card,border:`2px solid ${T.line}`,borderRadius:12,padding:"7px 12px",fontSize:13,fontWeight:800,color:T.ink,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>
                {lang==="th"?"🇹🇭 TH":"🇬🇧 EN"}
              </button>
              <div style={{fontSize:56,marginBottom:10}}>☕</div>
              <div style={{fontSize:22,fontWeight:800,color:T.ink}}>{t("greeting")} {user?.name||t("hostDefaultName")}!</div>
              <div style={{fontSize:14,color:T.inkSoft,marginTop:6}}>{t("greetingSub")}</div>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:12,marginBottom:20}}>
              <button onClick={()=>setView(V.SU)} style={S.btnBig}>{t("startMeal")}</button>
              {hist.length>0&&<>
                <button onClick={()=>setView(V.HI)} style={S.btnGhost}>{t("viewHistory")} ({hist.length} {t("meals")})</button>
                <div style={{display:"flex",gap:10}}>
                  <button onClick={()=>setView(V.B)} style={{...S.btnGhost,fontSize:14}}>{t("friendsBond")}</button>
                  <button onClick={()=>setView(V.DS)} style={{...S.btnGhost,fontSize:14}}>{t("debtTotal")}</button>
                </div>
                <button onClick={()=>setView(V.RC)} style={{...S.btnGhost,fontSize:14}}>{t("monthlyRecap")}</button>
              </>}
            </div>

            <div style={S.card}>
              <div style={{fontSize:16,fontWeight:800,color:T.ink,marginBottom:14,display:"flex",alignItems:"center",gap:8}}>
                <FaceAvatar idx={0} size={32} host/> {t("myProfile")}
              </div>
              <div style={{marginBottom:14}}>
                <div style={{fontSize:13,color:T.inkSoft,marginBottom:8,fontWeight:600}}>{t("promptpayNumber")}</div>
                <input value={phone} onChange={e=>hPhone(e.target.value)} placeholder="0xx-xxx-xxxx" inputMode="tel" style={S.inp}/>
              </div>
              <div style={{fontSize:13,color:T.inkSoft,marginBottom:10,fontWeight:600}}>{t("qrReceive")}</div>
              {qr?(
                <div style={{display:"flex",alignItems:"center",gap:14}}>
                  <img src={qr} alt="QR" style={{width:72,height:72,borderRadius:14,objectFit:"contain",background:"#fff",border:`2px solid ${T.line}`,padding:4,flexShrink:0}}/>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,color:T.oliveDeep,fontWeight:700,marginBottom:8}}>{t("qrReady")}</div>
                    <div style={{display:"flex",gap:8}}>
                      <button onClick={()=>qrR.current?.click()} style={{flex:1,padding:"8px 0",background:"transparent",border:`2px solid ${T.line}`,borderRadius:10,color:T.inkSoft,fontSize:13,cursor:"pointer",fontWeight:600}}>{t("change")}</button>
                      <button onClick={rmQR} style={{flex:1,padding:"8px 0",background:"transparent",border:`2px solid ${T.red}`,borderRadius:10,color:T.red,fontSize:13,cursor:"pointer",fontWeight:600}}>{t("delete")}</button>
                    </div>
                  </div>
                </div>
              ):(
                <button onClick={()=>qrR.current?.click()} style={{...S.btnGhost,borderColor:T.olive,color:T.oliveDeep,padding:"14px"}}>{t("addQrPhoto")}</button>
              )}
              <input ref={qrR} type="file" accept="image/*" style={{display:"none"}} onChange={e=>{if(e.target.files[0])hQR(e.target.files[0]);}}/>
            </div>

            <div style={{display:"flex",gap:10,marginTop:14}}>
              <button onClick={doBackup} style={{flex:1,padding:"12px",background:"transparent",border:`2px solid ${T.line}`,borderRadius:14,color:T.inkSoft,fontSize:13,cursor:"pointer",fontWeight:600}}>{t("backup")}</button>
              <button onClick={()=>restoreRef.current?.click()} style={{flex:1,padding:"12px",background:"transparent",border:`2px solid ${T.line}`,borderRadius:14,color:T.inkSoft,fontSize:13,cursor:"pointer",fontWeight:600}}>{t("restore")}</button>
              <input ref={restoreRef} type="file" accept=".json" style={{display:"none"}} onChange={doRestore}/>
            </div>

            <button onClick={doOut} style={{width:"100%",padding:"12px",background:"transparent",border:"none",color:T.inkSoft,fontSize:13,cursor:"pointer",marginTop:16,textDecoration:"underline"}}>{t("logout")}</button>
          </div>
        )}

        {/* ════ SETUP ════ */}
        {view===V.SU&&(
          <div>
            <h2 style={S.h1}>{t("howManyToday")}</h2>
            <p style={S.sub}>{t("hostIsFirst")}</p>

            {squads.length>0&&(
              <div style={{marginBottom:20}}>
                <div style={{fontSize:14,color:T.inkSoft,fontWeight:700,marginBottom:10}}>{t("usedGroups")}</div>
                {squads.map(sq=>(
                  <div key={sq.id} style={{display:"flex",alignItems:"center",gap:10,background:T.card,border:`2px solid ${T.line}`,borderRadius:16,padding:"12px 14px",marginBottom:8}}>
                    <button onClick={()=>loadSq(sq)} style={{flex:1,background:"transparent",border:"none",textAlign:"left",cursor:"pointer",display:"flex",alignItems:"center",gap:10}}>
                      <div style={{display:"flex",marginLeft:-4}}>
                        {sq.members.slice(0,4).map((_,i)=><div key={i} style={{marginLeft:i>0?-10:0}}><FaceAvatar idx={i} size={30} host={i===0}/></div>)}
                      </div>
                      <div>
                        <div style={{fontSize:15,fontWeight:700,color:T.ink}}>{sq.name}</div>
                        <div style={{fontSize:12,color:T.inkSoft}}>{sq.members.length} {t("people")}</div>
                      </div>
                    </button>
                    <button onClick={()=>delSq(sq.id)} style={{background:"transparent",border:"none",color:T.inkSoft,fontSize:20,cursor:"pointer",padding:6}}>✕</button>
                  </div>
                ))}
              </div>
            )}

            {/* ตัวนับคนแบบใหญ่ กดง่าย + พิมพ์ได้ */}
            <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:24,marginBottom:24,background:T.card,border:`2px solid ${T.line}`,borderRadius:24,padding:"24px 0"}}>
              <button onClick={()=>chN(np-1)} style={{width:56,height:56,borderRadius:18,border:"none",background:T.cream,color:T.terracotta,fontSize:30,fontWeight:800,cursor:"pointer",boxShadow:`0 3px 0 ${T.line}`}}>−</button>
              <div style={{textAlign:"center"}}>
                <input
                  type="number" inputMode="numeric" value={np}
                  onChange={e=>chN(parseInt(e.target.value)||1)}
                  onFocus={e=>e.target.select()}
                  style={{width:90,fontSize:48,fontWeight:800,color:T.ink,lineHeight:1,background:"transparent",border:"none",outline:"none",textAlign:"center",padding:0}}
                />
                <div style={{fontSize:13,color:T.inkSoft,fontWeight:600}}>{t("people")}</div>
              </div>
              <button onClick={()=>chN(np+1)} style={{width:56,height:56,borderRadius:18,border:"none",background:T.cream,color:T.oliveDeep,fontSize:30,fontWeight:800,cursor:"pointer",boxShadow:`0 3px 0 ${T.line}`}}>+</button>
            </div>

            <div style={{display:"flex",flexDirection:"column",gap:10,marginBottom:20}}>
              {Array.from({length:np}).map((_,i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:12}}>
                  <FaceAvatar idx={i} size={46} host={i===0}/>
                  <input value={names[i]} onChange={e=>{const a=[...names];a[i]=e.target.value;setNames(a);}} placeholder={i===0?t("myNamePlaceholder"):`${t("friendPlaceholder")} ${i+1}`} style={{...S.inp,flex:1}}/>
                </div>
              ))}
            </div>

            {!showSS?(
              <button onClick={()=>setShowSS(true)} style={{...S.btnGhost,marginBottom:14,borderColor:T.gold,color:T.goldDeep,fontSize:14}}>{t("saveThisGroup")}</button>
            ):(
              <div style={{display:"flex",gap:10,marginBottom:14}}>
                <input value={sName} onChange={e=>setSName(e.target.value)} placeholder={t("groupNamePlaceholder")} style={{...S.inp,flex:1}}/>
                <button onClick={saveSq} style={{padding:"0 18px",background:T.gold,border:"none",borderRadius:14,color:"#5C4814",fontWeight:800,fontSize:14,cursor:"pointer"}}>{t("save")}</button>
                <button onClick={()=>setShowSS(false)} style={{padding:"0 14px",background:"transparent",border:`2px solid ${T.line}`,borderRadius:14,color:T.inkSoft,fontSize:14,cursor:"pointer"}}>✕</button>
              </div>
            )}

            {/* VAT selector — แบบใหญ่กดง่าย */}
            <div style={{...S.card,marginBottom:20}}>
              <div style={{fontSize:15,fontWeight:800,color:T.ink,marginBottom:12}}>{t("hasVat")}</div>
              <div style={{display:"flex",gap:8}}>
                {[{v:0,label:t("noVat")},{v:7,label:"7%"},{v:10,label:"10%"}].map(opt=>(
                  <button key={opt.v} onClick={()=>setVat(opt.v)}
                    style={{flex:1,padding:"14px 6px",borderRadius:14,cursor:"pointer",
                      background:vat===opt.v?T.terracotta:T.cream,
                      border:`2.5px solid ${vat===opt.v?T.terracotta:T.line}`,
                      fontSize:16,fontWeight:800,color:vat===opt.v?"#fff":T.ink}}>
                    {opt.label}
                  </button>
                ))}
              </div>
              {vat>0&&<div style={{marginTop:10,fontSize:12,color:T.goldDeep,fontWeight:600}}>{t("vatIncludedNote",{v:vat})}</div>}
            </div>

            <button onClick={()=>setView(V.SE)} style={S.btnBig}>{t("continueBtn")}</button>
          </div>
        )}

        {/* ════ SELECT ════ */}
        {view===V.SE&&(
          <div>
            {err&&<div style={S.err}>⚠️ {err}</div>}

            <button onClick={addBlank} style={{...S.btnBigGreen,marginBottom:14}}>
              <span style={{fontSize:22}}>+</span> {t("addMenuLabel")}
            </button>

            {/* Quick Split */}
            {!showQS?(
              <button onClick={()=>setShowQS(true)} style={{...S.btnGhost,borderColor:T.gold,color:T.goldDeep,marginBottom:16,fontSize:15}}>
                {t("quickSplitBtn")}
              </button>
            ):(
              <div style={{background:"#FFF8EC",border:`2.5px solid ${T.gold}`,borderRadius:18,padding:"16px",marginBottom:16}}>
                <div style={{fontSize:15,fontWeight:800,color:T.goldDeep,marginBottom:10}}>{t("quickSplitQ")}</div>
                <div style={{display:"flex",gap:10}}>
                  <input type="number" value={qsAmt} onChange={e=>setQsAmt(e.target.value)} placeholder="0" inputMode="numeric"
                    style={{...S.inp,flex:1,fontSize:22,fontWeight:800,color:T.goldDeep,textAlign:"center"}} onKeyDown={e=>e.key==="Enter"&&doQS()} autoFocus/>
                  <button onClick={doQS} style={{padding:"0 22px",background:T.gold,border:"none",borderRadius:14,color:"#5C4814",fontWeight:800,fontSize:17,cursor:"pointer"}}>{t("splitNow")}</button>
                </div>
                <button onClick={()=>{setShowQS(false);setQsAmt("");}} style={{marginTop:10,width:"100%",padding:"8px",background:"transparent",border:"none",color:T.inkSoft,fontSize:13,cursor:"pointer"}}>{t("cancel")}</button>
                {qsAmt&&parseInt(qsAmt)>0&&<div style={{fontSize:13,color:T.goldDeep,marginTop:8,textAlign:"center",fontWeight:700}}>{t("perPersonApprox",{v:fmt(parseInt(qsAmt)/np,rnd)})}</div>}
              </div>
            )}

            {/* แถวหน้าคน */}
            <div style={{display:"flex",gap:8,marginBottom:18,overflowX:"auto",paddingBottom:4}}>
              {dn.map((n,i)=>(
                <div key={i} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,flexShrink:0}}>
                  <FaceAvatar idx={i} size={40} host={i===0}/>
                  <span style={{fontSize:11,color:T.inkSoft,fontWeight:600,maxWidth:50,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{n}</span>
                </div>
              ))}
            </div>

            {items.length===0&&(
              <div style={{background:T.card,border:`2.5px dashed ${T.line}`,borderRadius:20,padding:"36px 20px",textAlign:"center",color:T.inkSoft,marginBottom:18}}>
                <div style={{fontSize:40,marginBottom:10}}>🍽️</div>
                <div style={{fontSize:15,fontWeight:600,whiteSpace:"pre-line"}}>{t("emptyStateTitle")}</div>
              </div>
            )}

            <div style={{display:"flex",flexDirection:"column",gap:14,marginBottom:18}}>
              {items.map(item=>{
                const tot=item.price*(item.qty||1);
                return(
                  <div key={item.id} style={{...S.card,padding:"16px"}}>
                    {/* row1: name + del */}
                    <div style={{display:"flex",gap:10,marginBottom:10,alignItems:"center"}}>
                      <input
                        value={item.name}
                        onChange={e=>uN(item.id,e.target.value)}
                        placeholder={t("itemNamePlaceholder")}
                        style={{...S.inp,flex:1,fontSize:16}}
                      />
                      <button onClick={()=>del(item.id)} style={{background:"#FBEEEA",border:"none",borderRadius:12,color:T.red,cursor:"pointer",fontSize:18,width:42,height:42,flexShrink:0,fontWeight:700}}>✕</button>
                    </div>

                    {/* Quick Tags — ใหญ่ มีไอคอน */}
                    <div style={{display:"flex",gap:8,overflowX:"auto",paddingBottom:6,marginBottom:12}}>
                      {QUICK_TAGS.map(tag=>{
                        const label=t(tag.key);
                        const active=item.tagKey===tag.key;
                        return(
                        <button key={tag.key} onClick={()=>{uTag(item.id,tag.key,label);setTimeout(()=>priceRefs.current[item.id]?.focus(),50);}}
                          style={{flexShrink:0,padding:"8px 14px",borderRadius:16,border:`2px solid ${active?T.terracotta:T.line}`,
                            background:active?"#FBF0E8":T.cream,
                            color:active?T.terracottaDeep:T.inkSoft,fontSize:13,cursor:"pointer",whiteSpace:"nowrap",fontWeight:700,display:"flex",alignItems:"center",gap:5}}>
                          <span style={{fontSize:15}}>{tag.icon}</span>{label}
                        </button>
                      );})}
                    </div>

                    {/* row2: price (กระชับ แต่ยังใหญ่) + qty */}
                    <div style={{display:"flex",gap:8,marginBottom:12,alignItems:"center"}}>
                      <div style={{display:"flex",alignItems:"center",gap:4,background:T.cream,border:`2.5px solid ${T.line}`,borderRadius:14,padding:"2px 10px",width:128,flexShrink:0}}>
                        <span style={{color:T.oliveDeep,fontSize:16,fontWeight:800}}>฿</span>
                        <input
                          ref={el=>priceRefs.current[item.id]=el}
                          type="number" value={item.price||""} onChange={e=>uP(item.id,e.target.value)} placeholder="0"
                          inputMode="numeric"
                          style={{width:"100%",background:"transparent",border:"none",outline:"none",textAlign:"right",color:T.oliveDeep,fontSize:22,fontWeight:800,padding:"8px 0"}}
                        />
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:4,background:T.cream,borderRadius:14,padding:"4px 8px",flexShrink:0,border:`2px solid ${T.line}`}}>
                        <button onClick={()=>uQ(item.id,(item.qty||1)-1)} style={{background:"transparent",border:"none",color:T.terracotta,fontSize:18,cursor:"pointer",width:26,height:26,fontWeight:800}}>−</button>
                        <span style={{color:T.ink,fontSize:16,fontWeight:800,minWidth:20,textAlign:"center"}}>{item.qty||1}</span>
                        <button onClick={()=>uQ(item.id,(item.qty||1)+1)} style={{background:"transparent",border:"none",color:T.oliveDeep,fontSize:18,cursor:"pointer",width:26,height:26,fontWeight:800}}>+</button>
                      </div>
                      {item.price>0&&item.eaters.length>0&&<span style={{marginLeft:"auto",fontSize:13,color:T.oliveDeep,fontWeight:700,whiteSpace:"nowrap"}}>{t("perPerson",{v:fmt(item.eaters.length?splitAmt(item.price*(item.qty||1),item.eaters.length,rnd)[0]:0,rnd)})}</span>}
                    </div>
                    {(item.qty||1)>1&&<div style={{fontSize:13,color:T.goldDeep,marginBottom:10,fontWeight:600}}>{item.qty} x ฿{item.price} = ฿{tot}</div>}

                    {/* ใครกิน — แถวหน้าคนกดได้ */}
                    <div style={{fontSize:13,color:T.inkSoft,fontWeight:700,marginBottom:8}}>{t("whoEats")}</div>
                    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
                      {dn.map((n,pi)=>{const e=item.eaters.includes(pi);return(
                        <button key={pi} onClick={()=>togE(item.id,pi)}
                          style={{display:"flex",flexDirection:"column",alignItems:"center",gap:3,cursor:"pointer",background:"transparent",border:"none",opacity:e?1:0.35,transition:"opacity 0.15s"}}>
                          <FaceAvatar idx={pi} size={38} host={pi===0}/>
                          {e&&<div style={{width:8,height:8,borderRadius:"50%",background:T.olive}}/>}
                        </button>
                      );})}
                      <button onClick={()=>togAll(item.id)} style={{padding:"8px 12px",borderRadius:14,border:`2px dashed ${T.line}`,background:"transparent",color:T.inkSoft,fontSize:12,cursor:"pointer",fontWeight:600}}>
                        {item.eaters.length===np?t("pickSome"):t("everyone")}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {items.length>0&&(
              <div style={{...S.card,marginBottom:16,background:"#F0F7EE",borderColor:T.olive}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:12}}>
                  <span style={{color:T.oliveDeep,fontSize:14,fontWeight:700}}>{items.length} {t("itemsTotal")}</span>
                  <span style={{...S.bigNumber,fontSize:28,color:T.oliveDeep}}>฿{gTotal}</span>
                </div>
                <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
                  {dn.map((n,i)=>(
                    <div key={i} style={{display:"flex",alignItems:"center",gap:6,background:"#fff",borderRadius:12,padding:"6px 10px 6px 6px"}}>
                      <FaceAvatar idx={i} size={26} host={i===0}/>
                      <span style={{fontSize:15,fontWeight:800,color:i===0?T.terracotta:T.oliveDeep}}>฿{fmt(pTotals[i],rnd)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invite Link */}
            {items.length>0&&(
              <div style={{marginBottom:14}}>
                {!inviteLink?(
                  <button onClick={genInviteLink} style={{...S.btnGhost,fontSize:13,padding:"12px",color:T.inkSoft}}>
                    {t("sendLinkToFriend")}
                  </button>
                ):(
                  <div style={{background:T.cream,border:`2px solid ${T.line}`,borderRadius:14,padding:"12px 14px"}}>
                    <div style={{fontSize:11,color:T.inkSoft,marginBottom:8,wordBreak:"break-all"}}>{inviteLink}</div>
                    <div style={{display:"flex",gap:8}}>
                      <button onClick={copyInviteLink} style={{flex:1,padding:"9px 0",background:T.terracotta,border:"none",borderRadius:10,color:"#fff",fontSize:13,fontWeight:700,cursor:"pointer"}}>
                        {linkCopied?t("copied"):t("copyLink")}
                      </button>
                      <button onClick={()=>setInviteLink("")} style={{padding:"9px 14px",background:"transparent",border:`2px solid ${T.line}`,borderRadius:10,color:T.inkSoft,fontSize:13,cursor:"pointer"}}>✕</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Validation banner — เตือนก่อนออกใบเสร็จ */}
            {(()=>{
              const noEaters=items.filter(it=>it.eaters.length===0);
              const zeroPrice=items.filter(it=>!it.price||it.price<=0);
              if(items.length===0||(noEaters.length===0&&zeroPrice.length===0))return null;
              return(
                <div style={{background:"#FFF8EC",border:`2px solid ${T.gold}`,borderRadius:16,padding:"14px 16px",marginBottom:14}}>
                  {noEaters.length>0&&<div style={{fontSize:13,color:T.goldDeep,fontWeight:700,marginBottom:zeroPrice.length>0?6:0}}>{t("noOneEatsWarning",{n:noEaters.length})}</div>}
                  {zeroPrice.length>0&&<div style={{fontSize:13,color:T.goldDeep,fontWeight:700}}>{t("zeroPriceWarning",{n:zeroPrice.length})}</div>}
                  <div style={{fontSize:12,color:T.inkSoft,marginTop:6}}>{t("fixBeforeReceipt")}</div>
                </div>
              );
            })()}

            <button onClick={goSum} disabled={items.length===0||items.some(it=>it.eaters.length===0||!it.price||it.price<=0)}
              style={{...S.btnBig,opacity:(items.length===0||items.some(it=>it.eaters.length===0||!it.price||it.price<=0))?0.4:1,cursor:(items.length===0||items.some(it=>it.eaters.length===0||!it.price||it.price<=0))?"not-allowed":"pointer"}}>
              {t("makeReceipt")}
            </button>
          </div>
        )}

        {/* ════ SUMMARY ════ */}
        {view===V.SM&&hist[0]&&(()=>{
          const rec=hist[0];
          return(
            <div>
              <RCard rec={rec} dn={rec.names} qr={qr} phone={phone} rnd={rec.rnd} rRef={rcptR} lang={lang}/>
              <div style={{marginTop:18,display:"flex",flexDirection:"column",gap:0}}>
                <ExportBtns rRef={rcptR} lang={lang}/>
                <button onClick={()=>copyTxt(rec)} style={{...S.btnBig,background:copied?T.olive:T.terracotta,boxShadow:`0 4px 0 ${copied?T.oliveDeep:T.terracottaDeep}`,marginBottom:12}}>
  {copied?("✅ "+t("copied")):t("sendToLine")}
                </button>
                <button onClick={reset} style={S.btnGhost}>{t("startNewMeal")}</button>
              </div>
            </div>
          );
        })()}

        {/* ════ HISTORY ════ */}
        {view===V.HI&&(
          <div>
            <h2 style={S.h1}>{t("pastMeals")}</h2>
            <p style={S.sub}>{hist.length} {t("totalMeals")}</p>

            {hist.length===0&&(
              <div style={{background:T.card,border:`2.5px dashed ${T.line}`,borderRadius:20,padding:"40px 20px",textAlign:"center",color:T.inkSoft}}>
                <div style={{fontSize:44,marginBottom:12}}>🕐</div>
                <div style={{fontSize:15,fontWeight:600}}>{t("noMealsYet")}</div>
              </div>
            )}

            <div style={{display:"flex",flexDirection:"column",gap:12}}>
              {hist.map((rec,idx)=>{
                const paid=getPM(rec.id);
                const ow=owed(rec.names,rec.personTotals||[]);
                const pc=ow.filter(o=>paid[o.n]).length;
                return(
                  <div key={rec.id} style={{...S.card,cursor:"pointer"}} onClick={()=>{setDIdx(idx);setView(V.HD);}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                      <div style={{display:"flex",gap:8,alignItems:"center"}}>
                        <div style={{display:"flex",marginLeft:4}}>
                          {rec.names.slice(0,4).map((_,i)=><div key={i} style={{marginLeft:i>0?-12:0}}><FaceAvatar idx={i} size={32} host={i===0}/></div>)}
                        </div>
                      </div>
                      <div style={{textAlign:"right"}}>
                        <div style={{fontWeight:800,fontSize:20,color:T.terracotta}}>฿{rec.grandTotal}</div>
                      </div>
                    </div>
                    <div style={{fontSize:12,color:T.inkSoft,marginBottom:10}}>{fmtDate(new Date(rec.date),lang)} • {rec.items.length} {t("addMenuLabel")}</div>
                    {ow.length>0&&(
                      <div style={{display:"flex",alignItems:"center",gap:8}}>
                        <BBar pct={(pc/ow.length)*100} col={T.olive}/>
                        <span style={{fontSize:12,color:pc===ow.length?T.oliveDeep:T.goldDeep,fontWeight:700}}>{pc}/{ow.length}</span>
                      </div>
                    )}
                    <button onClick={e=>{e.stopPropagation();delH(rec.id);}} style={{marginTop:10,background:"transparent",border:"none",color:T.inkSoft,fontSize:12,cursor:"pointer"}}>{t("deleteMeal")}</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ════ HDETAIL ════ */}
        {view===V.HD&&dIdx!=null&&hist[dIdx]&&(()=>{
          const rec=hist[dIdx];
          const ow=owed(rec.names,rec.personTotals||[]);
          const paid=getPM(rec.id);
          const r=rec.rnd!==undefined?rec.rnd:true;
          const remaining=ow.filter(o=>!paid[o.n]).reduce((s,o)=>s+o.a,0);
          return(
            <div>
              <RCard rec={rec} qr={qr} phone={phone} rnd={r} rRef={hdRef} lang={lang}/>
              {ow.length>0&&(
                <div style={{...S.card,marginTop:18}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                    <div style={{fontSize:16,fontWeight:800,color:T.ink}}>{t("whoTransferred")}</div>
{remaining>0?<span style={{fontSize:13,color:T.goldDeep,fontWeight:700}}>{t("remaining",{v:fmt(remaining,r)})}</span>:<span style={{fontSize:13,color:T.oliveDeep,fontWeight:700}}>{t("allDone")}</span>}
                  </div>
                  {ow.map((o,idx)=>{
                    const ip=!!paid[o.n];
                    return(
                      <button key={o.n} onClick={()=>togPaid(rec.id,o.n)}
                        style={{width:"100%",display:"flex",alignItems:"center",gap:12,padding:"14px",marginBottom:8,
                          background:ip?"#F0F7EE":T.cream,border:`2.5px solid ${ip?T.olive:T.line}`,borderRadius:16,cursor:"pointer"}}>
                        <FaceAvatar idx={rec.names.indexOf(o.n)} size={36}/>
                        <span style={{flex:1,fontSize:16,fontWeight:700,color:ip?T.oliveDeep:T.ink,textAlign:"left",textDecoration:ip?"line-through":"none"}}>{o.n}</span>
                        <span style={{fontSize:17,fontWeight:800,color:ip?T.oliveDeep:T.goldDeep}}>฿{fmt(o.a,r)}</span>
                        <div style={{width:28,height:28,borderRadius:10,background:ip?T.olive:"transparent",border:`2.5px solid ${ip?T.olive:T.lineStrong}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,color:"#fff",flexShrink:0}}>{ip?"✓":""}</div>
                      </button>
                    );
                  })}
                </div>
              )}
              <div style={{marginTop:18,display:"flex",flexDirection:"column",gap:0}}>
                <ExportBtns rRef={hdRef} lang={lang}/>
                <button onClick={()=>copyTxt(rec)} style={{...S.btnBig,background:copied?T.olive:T.terracotta,boxShadow:`0 4px 0 ${copied?T.oliveDeep:T.terracottaDeep}`}}>
  {copied?("✅ "+t("copied")):t("copyMessage")}
                </button>
              </div>
            </div>
          );
        })()}

        {/* ════ DEBT SIMPLIFY ════ */}
        {view===V.DS&&(()=>{
          const net=buildNetBalances(hist);
          const txns=simplifyDebts(net);
          const sorted=Object.entries(net).map(([n,v])=>({n,v:Math.round(v*100)/100})).sort((a,b)=>b.v-a.v);
          return(
            <div>
              <h2 style={S.h1}>{t("netDebtTitle")}</h2>
              <p style={S.sub}>{t("netDebtSub")}</p>

              {txns.length===0&&(
                <div style={{background:T.card,border:`2.5px dashed ${T.line}`,borderRadius:20,padding:"40px 20px",textAlign:"center",color:T.inkSoft}}>
                  <div style={{fontSize:44,marginBottom:12}}>🎉</div>
                  <div style={{fontSize:15,fontWeight:600}}>{t("allSettled")}</div>
                </div>
              )}

              {txns.length>0&&(
                <div style={{marginBottom:20}}>
                  <div style={{fontSize:14,color:T.inkSoft,fontWeight:700,marginBottom:10}}>{t("whoPaysWhom")}</div>
                  {txns.map((t,i)=>{
                    const fromIdx=Object.keys(net).indexOf(t.from);
                    const toIdx=Object.keys(net).indexOf(t.to);
                    return(
                      <div key={i} style={{...S.card,marginBottom:10,display:"flex",alignItems:"center",gap:12}}>
                        <FaceAvatar idx={fromIdx} size={38}/>
                        <div style={{flex:1}}>
                          <div style={{fontSize:15,fontWeight:700,color:T.ink}}>{t.from} → {t.to}</div>
                        </div>
                        <FaceAvatar idx={toIdx} size={38}/>
                        <span style={{fontSize:18,fontWeight:800,color:T.terracotta}}>฿{t.amount}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div>
                <div style={{fontSize:14,color:T.inkSoft,fontWeight:700,marginBottom:10}}>{t("netPerPerson")}</div>
                {sorted.map(({n,v})=>(
                  <div key={n} style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:T.card,border:`2px solid ${T.line}`,borderRadius:14,padding:"12px 16px",marginBottom:8}}>
                    <span style={{fontSize:15,fontWeight:700,color:T.ink}}>{n}</span>
                    <span style={{fontSize:15,fontWeight:800,color:v>0?T.oliveDeep:v<0?T.red:T.inkSoft}}>
                      {v>0?t("willReceive",{v}):v<0?t("willPay",{v:Math.abs(v)}):t("evenSteven")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* ════ RECAP ════ */}
        {view===V.RC&&(
          <div>
            <h2 style={S.h1}>{t("monthlyRecap")}</h2>
            <p style={S.sub}>{t("monthlyRecapSub")}</p>
            {mo.length===0&&(
              <div style={{background:T.card,border:`2.5px dashed ${T.line}`,borderRadius:20,padding:"40px 20px",textAlign:"center",color:T.inkSoft}}>
                <div style={{fontSize:44,marginBottom:12}}>📊</div>
                <div style={{fontSize:15,fontWeight:600}}>{t("noDataYet")}</div>
              </div>
            )}
            {mo.map((m,i)=>(<RecapCard key={i} m={m} lang={lang}/>))}
          </div>
        )}

        {/* ════ BOND ════ */}
        {view===V.B&&(()=>{
          const an=[...new Set(hist.flatMap(r=>r.names))].sort();
          const pairs=[];for(let a=0;a<an.length;a++)for(let b=a+1;b<an.length;b++)pairs.push([an[a],an[b]]);
          const now=Date.now(),m30=30*24*60*60*1e3;
          const rec30=hist.filter(r=>now-new Date(r.date).getTime()<=m30);
          return(
            <div>
              <h2 style={S.h1}>{t("friendsTitle")}</h2>
              <p style={S.sub}>{t("friendsSub")}</p>
              {pairs.length===0&&(
                <div style={{background:T.card,border:`2.5px dashed ${T.line}`,borderRadius:20,padding:"40px 20px",textAlign:"center",color:T.inkSoft}}>
                  <div style={{fontSize:44,marginBottom:12}}>💜</div>
                  <div style={{fontSize:15,fontWeight:600}}>{t("eatTogetherFirst")}</div>
                </div>
              )}
              {an.length>0&&(
                <div style={{marginBottom:20}}>
                  <div style={{fontSize:14,color:T.inkSoft,fontWeight:700,marginBottom:10}}>{t("mealsPerPerson")}</div>
                  {an.map((n,idx)=>{const cnt=rec30.filter(r=>r.names.includes(n)).length;const pct=Math.min(100,Math.round(cnt/10*100));const{c}=bLabel(pct,lang);return(
                    <div key={n} style={{...S.card,marginBottom:8,padding:"14px 16px"}}>
                      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                        <FaceAvatar idx={idx} size={30}/>
                        <span style={{fontSize:15,fontWeight:700,flex:1}}>{n}</span>
                        <span style={{fontSize:14,color:c,fontWeight:800}}>{cnt} {t("mealsCount")}</span>
                      </div>
                      <BBar pct={pct} col={c}/>
                    </div>
                  );})}
                </div>
              )}
              {pairs.length>0&&(
                <div>
                  <div style={{fontSize:14,color:T.inkSoft,fontWeight:700,marginBottom:10}}>{t("pairsWhoEat")}</div>
                  {pairs.map(([a,b])=>{const{c:cnt,pct}=calcBond(hist,a,b);return{a,b,cnt,pct};}).sort((x,y)=>y.pct-x.pct).map(({a,b,cnt,pct})=>{const{l,c}=bLabel(pct,lang);return(
                    <div key={a+b} style={{...S.card,borderColor:c+"55",marginBottom:10}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                        <span style={{fontSize:15,fontWeight:700}}>{a} × {b}</span>
                        <span style={{fontSize:14,fontWeight:800,color:c}}>{l}</span>
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:10}}><BBar pct={pct} col={c}/><span style={{fontSize:14,fontWeight:800,color:c,minWidth:42,textAlign:"right"}}>{pct}%</span></div>
                    </div>
                  );})}
                </div>
              )}
            </div>
          );
        })()}

      </div>

      <Toast toast={toast} onUndo={doUndo} onDismiss={dismissToast}/>
    </div>
  );
}

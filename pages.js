// pages.js — server-rendered HTML for the landing, booking and admin pages.
// Plain HTML + fetch, no build step, no framework. One small style block shared via inline.

const STYLE = `
  :root{--bg:#0b1020;--card:#121a30;--line:rgba(160,180,230,.16);--text:#eaf0fb;
    --muted:#9fb0cf;--accent:#5b8cff;--accent2:#35d6b8;--ok:#2fbf71;--err:#ff6b6b;}
  *{box-sizing:border-box}
  body{margin:0;background:radial-gradient(1000px 500px at 80% -10%,rgba(91,140,255,.15),transparent),
    var(--bg);color:var(--text);font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  .wrap{max-width:720px;margin:0 auto;padding:28px 20px}
  .brand{font-weight:800;font-size:1.3rem;letter-spacing:-.02em}
  .brand span{color:var(--accent2)}
  h1{font-size:1.9rem;margin:.2em 0;letter-spacing:-.02em}
  h2{font-size:1.15rem;margin:1.6em 0 .6em}
  p.muted,.muted{color:var(--muted)}
  .card{background:linear-gradient(180deg,var(--card),#0f1830);border:1px solid var(--line);
    border-radius:16px;padding:20px;margin:14px 0}
  label{display:block;font-size:.85rem;color:var(--muted);margin:10px 0 4px}
  input,select{width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);
    background:#0c1526;color:var(--text);font-size:1rem}
  button{cursor:pointer;border:0;border-radius:10px;padding:12px 18px;font-weight:700;font-size:1rem;
    background:linear-gradient(135deg,var(--accent),#6f80e9);color:#06101f}
  button.ghost{background:transparent;border:1px solid var(--line);color:var(--text)}
  .row{display:flex;gap:10px;flex-wrap:wrap}
  .row>*{flex:1;min-width:120px}
  .slot{display:inline-block;margin:5px 6px 0 0;padding:9px 13px;border:1px solid var(--line);
    border-radius:10px;background:#0c1526;cursor:pointer}
  .slot.sel{border-color:var(--accent);background:rgba(91,140,255,.18)}
  .svc{display:flex;justify-content:space-between;gap:12px;padding:12px;border:1px solid var(--line);
    border-radius:12px;margin:8px 0;cursor:pointer}
  .svc.sel{border-color:var(--accent2);background:rgba(53,214,184,.12)}
  .price{color:var(--accent2);font-weight:700;white-space:nowrap}
  .pill{display:inline-block;font-size:.72rem;color:var(--accent2);border:1px solid rgba(53,214,184,.4);
    border-radius:999px;padding:3px 10px}
  .note{font-size:.85rem;color:var(--muted)}
  .ok{color:var(--ok)} .err{color:var(--err)}
  table{width:100%;border-collapse:collapse;font-size:.92rem}
  th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line)}
  a{color:var(--accent)}
  code{background:#0c1526;padding:2px 7px;border-radius:6px;border:1px solid var(--line);font-size:.85rem}
`;

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><style>${STYLE}</style></head><body><div class="wrap">${body}</div></body></html>`;
}

export function landingPage(baseUrl) {
  return page("Slotly — Claude-powered booking pages", `
    <div class="brand">Slot<span>ly</span></div>
    <h1>Booking pages your customers build by talking to Claude.</h1>
    <p class="muted">Slotly gives small service businesses — salons, tutors, clinics, coaches —
    a live booking page. The owner sets it up in plain English through <b>their own Claude</b>;
    Slotly stores it, serves it, and takes bookings 24/7. No AI keys live in this app.</p>
    <div class="card">
      <span class="pill">For business owners</span>
      <h2>1 · Connect Claude to Slotly</h2>
      <p class="note">Add this MCP server in Claude → Settings → Connectors:</p>
      <p><code>${baseUrl}/mcp</code></p>
      <h2>2 · Describe your business to Claude</h2>
      <p class="note">“I run a hair salon called Glow. Services: haircut 30 min ₹300,
      colour 90 min ₹1500. Open Mon–Sat 10–7.” Claude calls Slotly and your page goes live.</p>
      <h2>3 · Share your booking link</h2>
      <p class="note">Customers book themselves. You manage everything from an admin page.</p>
    </div>
    <p class="note">A prototype by Meghana Savaram.</p>
  `);
}

export function bookingPage(business, baseUrl) {
  // The customer-facing page. All data fetched client-side so the slot list stays fresh.
  return page(`Book · ${esc(business.name)}`, `
    <div class="brand">Slot<span>ly</span></div>
    <h1>${esc(business.name)}</h1>
    <p class="muted">${esc(business.type)}${business.location ? " · " + esc(business.location) : ""}</p>
    <div class="card">
      <h2>Choose a service</h2>
      <div id="services"></div>
      <div class="row">
        <div><label>Date</label><input type="date" id="date"/></div>
      </div>
      <label>Available times</label>
      <div id="slots" class="note">Pick a service and date.</div>
      <div class="row">
        <div><label>Your name</label><input id="cname" placeholder="Full name"/></div>
        <div><label>Phone</label><input id="cphone" placeholder="Phone number"/></div>
      </div>
      <p><button id="book">Confirm booking</button></p>
      <p id="msg" class="note"></p>
    </div>
    <p class="note">Powered by Slotly.</p>
    <script>
      const ID = ${JSON.stringify(business.id)};
      const API = ${JSON.stringify(baseUrl)};
      let svc=null, slot=null, biz=null;
      const el=id=>document.getElementById(id);
      const fmtP=p=>p?("₹"+p):"Free";
      async function load(){
        biz = await (await fetch(API+"/api/b/"+ID)).json();
        el("services").innerHTML = biz.services.map(s=>
          '<div class="svc" data-id="'+s.id+'"><div><b>'+esc(s.name)+'</b><br><span class="note">'
          +s.minutes+' min</span></div><div class="price">'+fmtP(s.price)+'</div></div>').join("")
          || '<p class="note">No services yet.</p>';
        document.querySelectorAll(".svc").forEach(d=>d.onclick=()=>{
          document.querySelectorAll(".svc").forEach(x=>x.classList.remove("sel"));
          d.classList.add("sel"); svc=biz.services.find(s=>s.id===d.dataset.id); slot=null; loadSlots();
        });
        const DOW=["sun","mon","tue","wed","thu","fri","sat"];
        let d=new Date(Date.now()+864e5);
        for(let i=0;i<7;i++){ if(biz.hours&&biz.hours[DOW[d.getDay()]]) break; d.setDate(d.getDate()+1); }
        el("date").value=d.toISOString().slice(0,10);
        el("date").min=new Date().toISOString().slice(0,10);
        el("date").onchange=loadSlots;
      }
      async function loadSlots(){
        if(!svc){return;}
        const r=await fetch(API+"/api/b/"+ID+"/slots?date="+el("date").value+"&minutes="+svc.minutes);
        const {slots}=await r.json();
        el("slots").innerHTML = slots.length
          ? slots.map(s=>'<span class="slot" data-t="'+s+'">'+s+'</span>').join("")
          : '<span class="note">No times available — try another date.</span>';
        document.querySelectorAll(".slot").forEach(s=>s.onclick=()=>{
          document.querySelectorAll(".slot").forEach(x=>x.classList.remove("sel"));
          s.classList.add("sel"); slot=s.dataset.t;
        });
      }
      el("book").onclick=async()=>{
        const msg=el("msg"); msg.textContent="";
        if(!svc||!slot||!el("cname").value){msg.className="err";msg.textContent="Pick a service, time and enter your name.";return;}
        const r=await fetch(API+"/api/b/"+ID+"/book",{method:"POST",headers:{"content-type":"application/json"},
          body:JSON.stringify({service:svc.name,date:el("date").value,time:slot,customer:el("cname").value,phone:el("cphone").value})});
        const d=await r.json();
        if(d.booking){msg.className="ok";msg.textContent="Booked! "+svc.name+" on "+d.booking.date+" at "+d.booking.time+". See you then.";loadSlots();slot=null;}
        else{msg.className="err";msg.textContent=d.error==="slot_taken"?"That slot was just taken — pick another.":"Could not book.";}
      };
      function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
      load();
    </script>
  `);
}

export function adminPage(business, baseUrl) {
  return page(`Admin · ${esc(business.name)}`, `
    <div class="brand">Slot<span>ly</span> <span class="note">admin</span></div>
    <h1>${esc(business.name)}</h1>
    <p class="muted">Public booking link:
      <a href="${baseUrl}/b/${business.id}" target="_blank">${baseUrl}/b/${business.id}</a></p>
    <div class="card">
      <label>Admin token (from Claude when you created this)</label>
      <input id="token" placeholder="Paste your admin token to unlock"/>
      <p><button id="unlock">Unlock</button> <span id="umsg" class="note"></span></p>
    </div>
    <div id="panel" style="display:none">
      <div class="card">
        <h2>Services</h2>
        <div id="svcs"></div>
        <p><button class="ghost" id="addsvc">+ Add service</button></p>
        <p><button id="savesvc">Save services</button> <span id="smsg" class="note"></span></p>
      </div>
      <div class="card">
        <h2>Bookings</h2>
        <div id="bookings"><p class="note">No bookings yet.</p></div>
      </div>
    </div>
    <script>
      const ID=${JSON.stringify(business.id)}, API=${JSON.stringify(baseUrl)};
      const el=id=>document.getElementById(id); let token="", biz=null;
      el("unlock").onclick=async()=>{
        token=el("token").value.trim();
        const r=await fetch(API+"/api/b/"+ID+"/admin?token="+encodeURIComponent(token));
        if(!r.ok){el("umsg").className="err";el("umsg").textContent="Wrong token.";return;}
        biz=await r.json(); el("panel").style.display="block"; el("umsg").textContent="";
        renderSvcs(); renderBookings();
      };
      function svcRow(s={name:"",minutes:30,price:0}){
        const d=document.createElement("div"); d.className="row"; d.style.marginBottom="6px";
        d.innerHTML='<input placeholder="Service" value="'+esc(s.name)+'"/>'
          +'<input type="number" placeholder="Minutes" value="'+s.minutes+'" style="max-width:110px"/>'
          +'<input type="number" placeholder="Price" value="'+s.price+'" style="max-width:110px"/>'
          +'<button class="ghost" style="flex:0" onclick="this.parentElement.remove()">✕</button>';
        return d;
      }
      function renderSvcs(){el("svcs").innerHTML="";(biz.services||[]).forEach(s=>el("svcs").append(svcRow(s)));}
      el("addsvc").onclick=()=>el("svcs").append(svcRow());
      el("savesvc").onclick=async()=>{
        const services=[...el("svcs").children].map(r=>{const i=r.querySelectorAll("input");
          return{name:i[0].value,minutes:+i[1].value,price:+i[2].value};}).filter(s=>s.name);
        const r=await fetch(API+"/api/b/"+ID+"/services?token="+encodeURIComponent(token),
          {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({services})});
        biz=await r.json(); el("smsg").className="ok"; el("smsg").textContent="Saved."; renderSvcs();
      };
      function renderBookings(){
        const b=biz.bookings||[];
        el("bookings").innerHTML = b.length? '<table><tr><th>Date</th><th>Time</th><th>Service</th><th>Customer</th><th>Phone</th></tr>'
          +b.map(x=>'<tr><td>'+x.date+'</td><td>'+x.time+'</td><td>'+esc(x.service)+'</td><td>'+esc(x.customer)+'</td><td>'+esc(x.phone||"")+'</td></tr>').join("")+'</table>'
          : '<p class="note">No bookings yet.</p>';
      }
      function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
    </script>
  `);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

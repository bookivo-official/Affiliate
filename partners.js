'use strict';
const cfg=window.BOOKIVO_SUPABASE_CONFIG, client=supabase.createClient(cfg.url,cfg.publishableKey,{auth:{storageKey:'bookivo-partners-session'}});
const $=s=>document.querySelector(s),app=$('#app'),nav=$('#nav'),dlg=$('#modal'),panel=$('#panel');
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rupee=n=>'₹'+Number(n).toLocaleString('en-IN'),date=v=>new Date(v).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'});
const store='https://bookivo.in/',base=new URL('./',location.href),bookUrl=id=>store+({'cookbook':'BOOK-1/','book-2':'BOOK-2/','book-3':'BOOK-3/'}[id]||'books.html');
let state,user,tab='Home',days=7,filter='',ref,email='',previewRate=0,checkedBoost='';
const btn=(label,act,value='',primary=false)=>'<button type="button" data-act="'+act+'" data-value="'+escape(value)+'" class="'+(primary?'primary':'')+'">'+escape(label)+'</button>';
const card=(title,body)=>'<section class="card"><h2>'+escape(title)+'</h2>'+body+'</section>';
const input=(title,name,type='text',attrs='')=>'<label>'+title+'<input name="'+name+'" type="'+type+'" required '+attrs+'></label>';
const metric=(label,value)=>'<div class="card"><small>'+label+'</small><div class="metric">'+escape(value)+'</div></div>';
const terms='<details><summary>Partner terms</summary><p>Earn on confirmed purchases of ebooks priced above ₹80 before discount. Your own purchases qualify. The buyer enters your code for 5% off. Each order earns commission on its eligible items, rounded up once to the next whole rupee. After 20 qualifying orders, future orders earn 40%. Boosts cannot exceed 40%. Earnings are pending for seven days. Share only approved promotional material and disclose your affiliate relationship. Manual payout requests are normally processed within 24 hours.</p></details>';
const agree='<label><input type="checkbox" name="terms" required> I agree to the partner terms.</label>';
async function rpc(name,params){const {data,error}=await client.rpc(name,params);if(error)throw Error(error.message);return data;}
const portal=(action,args={})=>rpc('bp_portal',{action,args});
function toast(message,bad=false){const n=$('#notice');n.hidden=false;n.className=bad?'bad':'';n.textContent=message;clearTimeout(n.timer);n.timer=setTimeout(()=>n.hidden=true,4500);}
function modal(html){panel.innerHTML=html;if(!dlg.open)dlg.showModal();}
function shareUrl(link){const u=new URL(base);u.searchParams.set('r',link.id);return u.href;}
function book(id){return state.books.find(b=>b.id===id);}
function linkCard(l){const clicks=state.visits.filter(v=>v.link===l.id).reduce((a,v)=>a+v.clicks,0);return card(l.label||book(l.book)?.title||'Partner link','<p>'+escape(book(l.book)?.title)+' · '+clicks+' recent visits</p><div class="tools">'+btn('Copy link','copy',shareUrl(l))+btn('Copy caption','copy','Affiliate · Explore '+(book(l.book)?.title||'this ebook')+' at BOOKIVO. Use '+state.code+' for 5% off. '+shareUrl(l))+btn('Share','share',shareUrl(l))+btn('Preview buyer page','preview',l.book)+'</div>');}
function bookDisplay() {
  return `<figure class="book-display" aria-label="Featured BOOKIVO ebooks">
    <div class="jacket toolkit"><img src="assets/toolkit-cover.webp" alt="The AI Toolkit"></div>
    <div class="jacket cookbook"><img src="assets/cookbook-cover.webp" alt="Bachelor Survival Cookbook"></div>
    <figcaption>From the BOOKIVO catalogue</figcaption>
  </figure>`;
}
function auth() {
  const signingIn = location.hash === '#signin';
  document.body.dataset.screen = signingIn ? 'signin' : 'landing';
  app.innerHTML = signingIn ? `<div class="auth-wrap">
    <form id="email" class="login">
      <a class="back" href="#">← Back to Partners</a>
      <h1>Partner sign-in</h1>
      <p>Enter your email to join or return to your workspace.</p>
      ${input('Email address','email','email','autocomplete="email" placeholder="you@example.com"')}
      <button class="primary">Send email code</button>
    </form></div>` : `<section class="opening">
      <div class="opening-copy"><h1>Books worth<br><em>sharing.</em></h1>
      <p>Recommend BOOKIVO ebooks to your readers. Give them 5% off and earn from every qualifying sale.</p>
      <a class="button primary" href="#signin">Join BOOKIVO Partners <span aria-hidden="true">↗</span></a></div>
      ${bookDisplay()}
    </section><section class="programme" aria-label="How partner earnings work">
      <div><strong>20%</strong><p>Starting commission on eligible ebooks priced above ₹80.</p></div>
      <div><strong>40%</strong><p>Ambassador commission after your first 20 qualifying sales.</p></div>
      <div><strong>₹500</strong><p>Minimum UPI withdrawal. Gift cards start at ₹100.</p></div>
    </section>`;
  document.querySelector('#enter').hidden = signingIn;
}
window.addEventListener('hashchange', () => {
  if (!user && ['landing','signin'].includes(document.body.dataset.screen)) auth();
});
async function refresh(){state=await portal('home');render();}
function render(){document.body.dataset.screen=state.joined?'workspace':'enroll';$('#enter').hidden=true;nav.hidden=!state.joined;$('#signout').hidden=false;
if(!state.joined){app.innerHTML=card('Become a BOOKIVO Scout','<p>Activate your partner profile for '+escape(user.email)+'. Your earnings have their own wallet.</p><form id="join">'+terms+agree+'<button class="primary">'+(state.reader?'Upgrade to BOOKIVO Partners':'Create partner account')+'</button></form>');return;}
const w=state.wallet;
nav.innerHTML=['Home','Links','Sales','Wallet'].map(t=>'<button data-act="tab" data-value="'+t+'" aria-current="'+(tab===t)+'"><span class="nav-icon" aria-hidden="true">'+({Home:"⌂",Links:"↗",Sales:"▥",Wallet:"▤"}[t])+'</span>'+t+'</button>').join('');
if(tab==='Home'){
const recent=state.sales.filter(s=>Date.parse(s.paid)>=Date.now()-days*864e5),since=new Date(Date.now()-(days-1)*864e5).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
app.innerHTML='<section class="hero"><div><small>BOOKIVO '+(state.count>=20?'AMBASSADOR':'SCOUT')+'</small><h1>Your partner dashboard</h1><p>'+state.rate+'% commission · '+state.count+' confirmed orders</p><progress max="20" value="'+Math.min(20,state.count)+'"></progress><p>'+(state.count>=20?'Ambassador unlocked':(20-state.count)+' sales to Ambassador')+'</p>'+btn(state.links.length?'Create link':'Create my first link','create')+'</div><div class="covers"><img src="assets/cookbook-cover.webp" alt=""><img src="assets/toolkit-cover.webp" alt=""></div></section><div class="grid">'+metric('Available earnings',rupee(w.available))+metric('Pending',rupee(w.pending))+metric('Confirmed sales',state.count)+'</div>'+card('Performance','<div class="tools">'+btn('7 days','period',7)+btn('30 days','period',30)+'</div><p>Last '+days+' days · '+state.visits.filter(v=>v.day>=since).reduce((a,v)=>a+v.clicks,0)+' link visits · '+recent.length+' confirmed orders</p>'+btn('View earnings','tab','Wallet'))+'<div class="grid">'+state.books.map(b=>card(b.title,rupee(b.price/100)+' · '+(b.price>8000?'Earn '+rupee(Math.ceil(b.price*state.rate/10000))+' per single-book order':'Outside the commission programme'))).join('')+'</div>';
}else if(tab==='Links'){app.innerHTML='<div class="row"><h1>Your links</h1>'+btn('Create link','create','',true)+'</div>'+card('Your buyer code','<code>'+state.code+'</code> '+btn('Copy code','copy',state.code)+' '+btn('Copy personal link','copy',base+'?partner='+state.code)) +state.links.map(linkCard).join('')+card('Promotional library','<p>Use these BOOKIVO assets on Shorts, Reels, Stories, WhatsApp Status or Telegram. Add your link and an upfront Affiliate disclosure.</p><div class="grid">'+['cookbook-promo.webm','toolkit-promo.webm','cookbook-cover.webp','toolkit-cover.webp','recipe.webp','toolkit-inside.webp','toolkit-journey.webp','toolkit-learn.webp'].map(f=>'<div>'+(f.endsWith('webm')?'<video controls preload="none" class="kit" src="assets/'+f+'"></video>':'<img loading="lazy" class="kit" src="assets/'+f+'" alt="'+escape(f.split('.')[0])+'">')+'<a class="button" download href="assets/'+f+'">Download '+(f.endsWith('webm')?'video':'image')+'</a></div>').join('')+'</div>');}
else if(tab==='Sales'){const rows=state.sales.filter(s=>!filter||s.items.some(i=>i.title===filter));app.innerHTML='<h1>Your sales</h1><label>Filter by ebook<select id="filter"><option value="">All ebooks</option>'+state.books.map(b=>'<option '+(filter===b.title?'selected':'')+'>'+escape(b.title)+'</option>').join('')+'</select></label>'+rows.map(s=>card(rupee(s.earned)+' earned','<p>'+date(s.paid)+' · '+escape(s.id)+' · '+(Date.now()-Date.parse(s.paid)<7*864e5?'Pending':'Confirmed')+'</p><details><summary>View calculation</summary><p>'+s.items.map(i=>escape(i.title)+' '+rupee(i.price/100)).join('<br>')+'<br>'+rupee(s.basis/100)+' × '+s.rate+'%, rounded up to '+rupee(s.earned)+'. Available '+date(Date.parse(s.paid)+7*864e5)+'.</p></details>')).join('')+(!rows.length?card('No matching sales','Confirmed orders using your code will appear here.'):'')+btn('Report a missing sale','support');}
else{app.innerHTML='<h1>Your wallet</h1><div class="grid">'+metric('Available',rupee(w.available))+metric('Pending',rupee(w.pending))+metric('Withdrawal in progress',rupee(w.reserved))+metric('Paid',rupee(w.paid))+'</div>'+card('Withdraw earnings','<p>Choose an Amazon or Google Play gift card, or request UPI from ₹500. Allow up to 24 hours for manual processing.</p>'+btn('Withdraw','withdraw','',true)+' '+btn('Get payout help','support'))+card('Withdrawal history',state.payouts.map(x=>'<p><b>'+rupee(x.amount)+' · '+escape(x.method)+'</b> · '+escape(x.state)+'<br>'+date(x.created)+' · '+escape(x.reference||x.id)+'</p>').join('')||'Your requests will appear here.');}}
function create(){checkedBoost='';previewRate=state.rate;modal('<h2>Create an affiliate link</h2><form id="link"><label>Ebook<select name="book">'+state.books.filter(b=>b.price>8000).map(b=>'<option value="'+escape(b.id)+'">'+escape(b.title)+'</option>').join('')+'</select></label>'+input('Channel label','label','text','maxlength="60" placeholder="Instagram bio"')+'<label>Partner boost code (optional)<input name="boost" autocomplete="off"></label>'+btn('Check boost','boost')+'<p id="calc"></p>'+terms+agree+'<button class="primary">Create link</button></form>');calc();}
function calc(){const f=$('#link');if(!f)return;const b=book(f.book.value);if(b)$('#calc').textContent='Selling price '+rupee(b.price/100)+' · Buyer saves 5% · Estimated checkout '+rupee(Math.floor((b.price-Math.round(b.price*.05))/100))+' · You earn '+rupee(Math.ceil(b.price*previewRate/10000))+' at '+previewRate+'%.';}
async function withdraw(){const res=await client.auth.getUser();if(res.error)throw res.error;user=res.data.user;
if(!user.phone_confirmed_at||!user.phone){modal('<h2>Verify your mobile</h2><p>We use your verified number for payout updates and manual gift-card delivery.</p><form id="phone">'+input('Mobile including country code','phone','tel','placeholder="+919876543210" pattern="[+][1-9][0-9]{7,14}"')+'<button>Send SMS code</button></form>');return;}
modal('<h2>Request withdrawal</h2><p>Available '+rupee(state.wallet.available)+' · Delivery to '+escape(user.email)+' and '+escape(user.phone)+'</p><form id="withdraw"><label>Method<select name="method"><option>Amazon</option><option>Google Play</option><option>UPI</option></select></label><div id="amount"></div><button class="primary">Review withdrawal</button></form>');amount();}
function amount(){const upi=$('#withdraw').elements.namedItem('method').value==='UPI';$('#amount').innerHTML=upi?input('Amount in rupees (minimum ₹500)','amount','number','min="500" step="1"')+input('UPI ID (including FamPay UPI)','upi'):'<label>Gift card amount<select name="amount">'+[100,250,500,1000].map(v=>'<option value="'+v+'">₹'+v+'</option>').join('')+'</select></label>';}
function support(){const number=window.BOOKIVO_WHATSAPP_NUMBER;if(!/^\d{8,15}$/.test(number||'')){toast('WhatsApp support number is awaiting configuration.',true);return;}window.open('https://wa.me/'+number,'_blank','noopener');}
$('#support').onclick=e=>{e.preventDefault();support();};$('#close').onclick=()=>dlg.close();
async function copy(v){await navigator.clipboard.writeText(v);toast('Copied');}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,v=el.dataset.value;try{if(a==='tab'){tab=v;render();scrollTo(0,0);}if(a==='period'){days=Number(v);render();}if(a==='create')create();if(a==='support')support();if(a==='copy')await copy(v);if(a==='share'){if(navigator.share)await navigator.share({url:v});else await copy(v);}if(a==='preview')window.open(bookUrl(v),'_blank','noopener');if(a==='withdraw')await withdraw();if(a==='boost'){const f=$('#link'),key=f.boost.value;const rate=await portal('preview',{boost:key});if(f.boost.value===key){checkedBoost=key.trim();previewRate=Math.max(state.rate,rate);calc();toast('Boost checked');}}}catch(err){toast(err.message,true);}});
document.onchange=e=>{if(e.target.id==='filter'){filter=e.target.value;render();}if(e.target.name==='book')calc();if(e.target.name==='method')amount();};
document.oninput=e=>{if(e.target.name==='boost'){checkedBoost='';e.target.form.terms.checked=false;previewRate=state.rate;calc();}};
let pay;
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,v=Object.fromEntries(new FormData(f)),button=f.querySelector('button:not([type=button])');if(button)button.disabled=true;
try{let result;
if(f.id==='email'){email=v.email.trim();result=await client.auth.signInWithOtp({email});if(result.error)throw result.error;f.outerHTML='<form class="login" id="otp"><a class="back" href="#">← Back to Partners</a><h2>Check your email</h2><p>Enter the code sent to '+escape(email)+'.</p>'+input('Email code','otp','text','inputmode="numeric" autocomplete="one-time-code"')+'<button>Verify & continue</button></form>';}
if(f.id==='otp'){result=await client.auth.verifyOtp({email,token:v.otp,type:'email'});if(result.error)throw result.error;user=result.data.user;await refresh();}
if(f.id==='join'){state=await portal('join',{terms:'v1'});render();}
if(f.id==='link'){if(v.boost.trim()!==checkedBoost)throw Error('Check your boost before accepting the terms');state=await portal('link',{...v,terms:'v1'});dlg.close();tab='Links';render();toast('Link created');}
if(f.id==='phone'){ref=v.phone;result=await client.auth.updateUser({phone:ref});if(result.error)throw result.error;modal('<h2>Verify SMS code</h2><form id="sms">'+input('SMS code','token','text','inputmode="numeric" autocomplete="one-time-code"')+'<button>Verify number</button></form>');}
if(f.id==='sms'){result=await client.auth.verifyOtp({phone:ref,token:v.token,type:'phone_change'});if(result.error)throw result.error;await withdraw();}
if(f.id==='withdraw'){if(+v.amount>state.wallet.available)throw Error('Amount exceeds your available earnings');pay={request_id:crypto.randomUUID(),amount_rupees:+v.amount,method:v.method,upi:v.upi||''};modal('<h2>Confirm withdrawal</h2><p>'+rupee(+v.amount)+' via '+escape(v.method)+' to '+escape(v.upi||user.email)+' · '+escape(user.phone)+'</p><form id="confirmPay"><button class="primary">Confirm request</button></form>');}
if(f.id==='confirmPay'){await rpc('bp_withdraw',pay);dlg.close();await refresh();toast('Withdrawal requested');}
}catch(err){toast(err.message,true);if(dlg.open){let message=panel.querySelector('[role=alert]');if(!message){message=document.createElement('p');message.setAttribute('role','alert');panel.append(message);}message.textContent=err.message;}}finally{if(button)button.disabled=false;}});
$('#signout').onclick=async()=>{const {error}=await client.auth.signOut({scope:'local'});if(error)return toast(error.message,true);location.assign(base);};
(async()=>{const params=new URLSearchParams(location.search);
if(params.has('r')||params.has('partner')){const data=params.has('r')?await rpc('bp_visit',{link_id:params.get('r')}):await rpc('bp_personal',{buyer_code:params.get('partner')});if(!data)throw Error('This partner link is unavailable');app.innerHTML=card(data.title||'BOOKIVO reader offer','<p>Use this code at checkout for 5% off.</p><code>'+escape(data.code)+'</code> '+btn('Copy code','copy',data.code)+' <a class="button primary" href="'+(data.slug?store+'book.html?slug='+encodeURIComponent(data.slug):store+'books.html')+'">Browse '+(data.slug?'ebook':'books')+'</a>');return;}
const res=await client.auth.getSession();if(res.error)throw res.error;user=res.data.session?.user;if(user)await refresh();else auth();
})().catch(e=>{app.textContent=e.message;});


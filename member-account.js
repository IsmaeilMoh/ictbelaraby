(async function(){
 'use strict';
 const script=document.currentScript;
 const settings=window.ICTMemberConfig;
 const store=window.ICTMemberData;
 const redirectTo=new URL('index.html',script.src).href;
 const theme=document.querySelector('header #theme');
 if(!theme||!store)return;
 const button=document.createElement('button');
 button.className='ict-member-button';
 button.type='button';
 button.setAttribute('aria-haspopup','dialog');
 button.innerHTML='<span class="ict-member-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="8" r="3.3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg></span><span class="ict-member-label">الحساب</span>';
 button.setAttribute('aria-label','الحساب');
 const mark=button.querySelector('.ict-member-mark');
 const silhouette=mark.firstElementChild;
 theme.before(button);
 const dialog=document.createElement('dialog');
 dialog.className='ict-member-dialog';
 dialog.setAttribute('aria-labelledby','ict-member-title');
 dialog.innerHTML=`
  <header class="ict-member-heading"><h2 id="ict-member-title">حسابك في ICT بالعربي</h2><form method="dialog"><button type="submit" aria-label="إغلاق">×</button></form></header>
  <p data-auth-message role="status"></p>
  <div data-auth-guest hidden>
   <div class="ict-member-modes" role="group" aria-label="الدخول أو التسجيل">
    <button type="button" data-mode="signin" aria-pressed="true">تسجيل الدخول</button>
    <button type="button" data-mode="signup" aria-pressed="false">إنشاء حساب</button>
   </div>
   <form data-auth-email>
    <label>البريد الإلكتروني<input type="email" name="email" autocomplete="email" dir="ltr" maxlength="254" required></label>
    <button type="submit">أرسل رابط الدخول</button>
   </form>
   <button data-auth-google type="button" hidden>المتابعة باستخدام Google</button>
  </div>
  <div data-auth-member hidden>
   <p data-auth-identity dir="auto"></p>
   <nav aria-label="بيانات حسابك">
    <a data-member-path="index.html#markets">قائمة المتابعة</a>
    <a data-member-path="decision-center.html#saved-opportunities">الفرص المحفوظة</a>
    <a data-member-path="index.html#academy">الأكاديمية</a>
   </nav>
   <button data-auth-import type="button">استيراد بيانات هذا الجهاز</button>
   <button data-auth-logout type="button">تسجيل الخروج</button>
  </div>
  <p data-auth-sync role="status"></p>`;
 document.body.append(dialog);
 const find=selector=>dialog.querySelector(selector);
 const guest=find('[data-auth-guest]'),member=find('[data-auth-member]');
 const message=find('[data-auth-message]'),sync=find('[data-auth-sync]');
 const emailForm=find('[data-auth-email]');
 const google=find('[data-auth-google]');
 let client,user=null,mode='signin',busy=false;
 for(const link of dialog.querySelectorAll('[data-member-path]'))link.href=new URL(link.dataset.memberPath,redirectTo).href;
 button.addEventListener('click',()=>dialog.showModal());
 dialog.addEventListener('close',()=>button.focus());
 document.addEventListener('ict:member-status',event=>{
  sync.textContent=event.detail;
  button.title=event.detail||'الحساب';
 });
 function renderUser(session){
  user=session?.user||null;
  guest.hidden=Boolean(user);
  member.hidden=!user;
  button.setAttribute('aria-label',user?'حسابي':'الحساب');
  button.querySelector('.ict-member-label').textContent=user?'حسابي':'الحساب';
  const name=user?.user_metadata?.full_name||user?.email;
  mark.replaceChildren(typeof name==='string'&&name.trim()?Array.from(name.trim())[0].toLocaleUpperCase():silhouette);
  find('[data-auth-identity]').textContent=user?.email||'';
  store.connect(client,user?.id);
 }
 async function action(work){
  if(busy||!client)return;
  busy=true;
  const actions=dialog.querySelectorAll('[data-mode],[data-auth-email] input,[data-auth-email] button,[data-auth-google],[data-auth-import],[data-auth-logout]');
  actions.forEach(control=>{control.disabled=true});
  message.textContent='';
  try{await work();}
  catch{message.textContent='تعذّر إكمال العملية. تحقق من الاتصال وحاول مجددًا.';}
  finally{actions.forEach(control=>{control.disabled=false});busy=false;}
 }
 for(const chooser of dialog.querySelectorAll('[data-mode]'))chooser.addEventListener('click',()=>{
  mode=chooser.dataset.mode;
  for(const option of dialog.querySelectorAll('[data-mode]'))option.setAttribute('aria-pressed',String(option===chooser));
  emailForm.querySelector('button').textContent=mode==='signup'?'أرسل رابط تأكيد الحساب':'أرسل رابط الدخول';
 });
 emailForm.addEventListener('submit',event=>{
  event.preventDefault();
  const email=new FormData(emailForm).get('email').trim();
  action(async()=>{
   const {error}=await client.auth.signInWithOtp({email,options:{emailRedirectTo:redirectTo,shouldCreateUser:mode==='signup'}});
   if(error&&error.status!==400&&error.status!==422)throw error;
   message.textContent='إذا أمكن إرسال الرابط لهذا البريد، ستجده في صندوق الوارد. افتح الرابط في المتصفح الذي طلبته منه.';
  });
 });
 google.addEventListener('click',()=>action(async()=>{
  const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo}});
  if(error)throw error;
 }));
 find('[data-auth-logout]').addEventListener('click',()=>action(async()=>{
  if(store.hasPending()){
   if(!window.confirm('توجد تغييرات لم تُزامن. هل تريد تسجيل الخروج وتجاهلها؟'))return;
  }
  const {error}=await client.auth.signOut({scope:'local'});
  if(error)throw error;
  renderUser(null);
  message.textContent='تم تسجيل الخروج.';
 }));
 find('[data-auth-import]').addEventListener('click',()=>action(async()=>{
  await store.importGuest();
  message.textContent='تم استيراد البيانات المتاحة من هذا الجهاز.';
 }));
 // Keep the opt-in in this browser so the approved callback URL can stay exact.
 const pilotKey='ict-member-email-pilot';
 const parameters=new URLSearchParams(location.search);
 let pilot=false;
 if(settings?.emailPilot===true){
  try{
   if(parameters.get('account-test')==='1')localStorage.setItem(pilotKey,'1');
   pilot=localStorage.getItem(pilotKey)==='1';
  }catch{pilot=parameters.get('account-test')==='1';}
 }
 if((settings?.enabled!==true&&!pilot)||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(settings?.url||'')||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(settings?.publishableKey||'')){
  message.textContent='الحسابات غير مفعّلة حاليًا. يمكنك متابعة استخدام الموقع وحفظ بياناتك على هذا الجهاز.';
  return;
 }
 message.textContent='جارٍ الاتصال بخدمة الحسابات…';
 try{
  await new Promise((resolve,reject)=>{
   const sdk=document.createElement('script');
   sdk.src=new URL('vendor/supabase-2.120.0.min.js',script.src).href;
   sdk.onload=resolve;
   sdk.onerror=reject;
   document.head.append(sdk);
  });
  const {createClient}=window.supabase;
  client=createClient(settings.url,settings.publishableKey,{auth:{flowType:'pkce'}});
  google.hidden=settings.enabled!==true||!settings.googleEnabled;
  client.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>renderUser(session),0);});
  const {data,error}=await client.auth.getSession();
  if(error)throw error;
  renderUser(data.session);
  message.textContent='';
  if(pilot&&parameters.has('code')){
   message.textContent=data.session?'تم تسجيل الدخول.':'تعذّر استكمال رابط الدخول. اطلب رابطًا جديدًا في هذا المتصفح.';
   if(!dialog.open)dialog.showModal();
  }
 }catch{
  message.textContent='تعذّر الاتصال بخدمة الحسابات.';
 }
})();

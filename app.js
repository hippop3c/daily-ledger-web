(()=>{
'use strict';
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
const $=id=>document.getElementById(id),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const paths={
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 calendar:'M4 5h16q1 0 1 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 1-2M8 3v4m8-4v4M3 10h18M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
 sheet:'M3 4h18v16H3zM3 10h18M10 10v10M3 15h18',
 prev:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',add:'M12 4v16M4 12h16',x:'M6 6l12 12M18 6 6 18',
 eye:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 off:'M3 3l18 18M6 7q-2 1-4 5 5 8 13 6M10 5q7-2 12 7l-3 4',
 cloud:'M7 19a5 5 0 0 1-1-10 6.2 6.2 0 0 1 12-1 5.5 5.5 0 0 1-1 11H7Zm2-6 2 2 4-4',
 store:'M4 11v10h16V11M2 8l2-5h16l2 5q0 5-5 2-3 3-5 0-3 3-5 0-5 3-5-2M9 21v-6h6v6',
 down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 pen:'M4 16l12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4',
 sort:'M4 7h16M6 12h12M9 17h6'
};
const ico=k=>'<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg></i>';
document.querySelectorAll('[data-ico]').forEach(e=>e.outerHTML=ico(e.dataset.ico));
const taipeiOffset=8*3600000,dayMs=86400000;
const pad=n=>String(n).padStart(2,'0'),today=()=>new Date(Date.now()+taipeiOffset).toISOString().slice(0,10);
let calendarDay=today(),midnightTimer;
let book,tab='home',period=calendarDay.slice(0,7),site='',signed=1,activeForm,msgTimer,saving=false,reading=false,masked=false;
let sortKey='mo',sortDirection='activity';
const fmt=n=>(Math.abs(n)/100).toLocaleString('en-US',{maximumFractionDigits:2});
const amount=n=>masked?'••••':(n>0?'+':n<0?'−':'')+fmt(n);
const tone=n=>masked?'':n>0?'pos':n<0?'neg':'';
const figure=n=>'<span class="num '+tone(n)+'">'+amount(n)+'</span>';
const sum=rs=>rs.reduce((n,x)=>n+x.amount,0),name=id=>book.cities.find(c=>c.city===id)?.name||'';
const venues=()=>book.cities.filter(c=>!site||c.city===site);
const options=(v,all=false)=>(all?'<option value="">全部娛樂城</option>':'')+book.cities.map(c=>'<option value="'+c.city+'" '+(c.city===v?'selected':'')+'>'+esc(c.name)+'</option>').join('');
const rows=(p,c)=>book.rows.filter(r=>(!c||r.city===c)&&r.date.startsWith(p));
const base=(p,c)=>book.bases.find(b=>b.city===c&&p.startsWith(b.date));
function balance(p,c){
 const list=rows(p,c),opening=book.bases.filter(b=>(!c||c===b.city)&&b.date.startsWith(p));
 const n=sum(opening)+sum(list.filter(r=>!r.allocated||!opening.some(b=>b.city===r.city&&r.date.startsWith(b.date))));
 return {n,any:!!(opening.length||list.length),count:list.length,days:sum(list),residue:n-sum(list)};
}
const year=()=>period.slice(0,4),month=()=>+period.slice(5),cut=()=>tab==='year'?year():period;
const shift=k=>new Date(Date.UTC(+year(),month()-1+k,1)).toISOString().slice(0,7);
const human=p=>p.length===4?p+' 年':p.slice(0,4)+' 年 '+Number(p.slice(5))+' 月';
function firstDate(){
 rollCalendar();
 return period===calendarDay.slice(0,7)?calendarDay:period+'-01';
}
// Dates are independent of cloud revisions. Follow the current period only,
// leaving a historical view or a form opened before midnight intact.
function rollCalendar(){
 const next=today();
 if(next===calendarDay||$('dialog').open||saving)return false;
 const oldMonth=calendarDay.slice(0,7),oldYear=calendarDay.slice(0,4);
 calendarDay=next;
 if(period===oldMonth||(tab==='year'&&year()===oldYear&&year()!==next.slice(0,4))){
  period=next.slice(0,7);
 }
 if(book)render();
 return true;
}
function scheduleMidnight(){
 clearTimeout(midnightTimer);
 midnightTimer=setTimeout(()=>{
  if(!document.hidden)update();
  scheduleMidnight();
 },dayMs-(Date.now()+taipeiOffset)%dayMs);
}
function announce(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(msgTimer);msgTimer=setTimeout(()=>$('toast').hidden=true,3000)}
function warning(s=''){$('warn').textContent=s;$('warn').hidden=!s;$('sync').classList.toggle('bad',!!s);$('state').textContent=s?'重新連線':'已同步'}
const sync=LedgerSync;
let checkOnClose=false;
const api=op=>op?sync.save(book,op):sync.read(book);
async function refresh(manual=false){
 rollCalendar();
 if(!book||!sync||reading||saving||$('dialog').open)return;
 reading=true;if(manual)$('state').textContent='同步中';
 try{
  const current=await api();warning();
  if(!saving&&!$('dialog').open&&(!book||current.revision>book.revision)){book=current;render()}
  if(manual)announce('已取得最新資料');
 }catch(e){warning(e.message);$('busy').hidden=true}finally{reading=false}
}
function chart(){
 const vals=Array.from({length:12},(_,i)=>balance(year()+'-'+pad(i+1),site));
 const cap=Math.max(100,...vals.map(x=>Math.abs(x.n))),factor=10**Math.floor(Math.log10(cap/100));
 const limit=Math.ceil(cap/100/factor*2)/2*factor*100;
 const label=n=>masked?'••':n>=1000000?+(n/1000000).toFixed(1)+'萬':fmt(n);
 $('chartPeriod').textContent=year()+' 年每月盈虧';
 $('chartVenue').textContent=name(site);
 $('clearSite').hidden=!site;
 $('clearSite').setAttribute('aria-label',site?'取消篩選「'+name(site)+'」，顯示全部娛樂城':'顯示全部娛樂城');
 const scales=[0,25,50,75,100];
 const note=i=>{const v=vals[i];$('chartNote').innerHTML=(i+1)+' 月　'+(v.any?figure(v.n):'尚無紀錄')+'　·　全年 '+figure(balance(year(),site).n)};
 $('graph').innerHTML='<div class="scale">'+scales.map(h=>'<span style="top:'+h+'%">'+(h>50?'−':'')+label(Math.abs((50-h)*limit/50))+'</span>').join('')+'</div><div class="plot">'+scales.map(h=>'<hr class="'+(h===50?'zero':'')+'" style="top:'+h+'%">').join('')+
 vals.map((v,i)=>'<button data-month="'+(i+1)+'" class="col '+(i===month()-1?'active':'')+'" aria-label="'+(i+1)+' 月 '+(v.any?amount(v.n):'無紀錄')+'"><b class="'+(v.n<0?'loss':'')+'" style="'+(v.n<0?'top':'bottom')+':50%;height:'+(masked||!v.n?0:Math.max(1.6,Math.abs(v.n)*50/limit))+'%"></b><em>'+(i+1)+(innerWidth>620?'月':'')+'</em></button>').join('')+'</div>';
 $('graph').querySelectorAll('.col').forEach((el,i)=>{el.onmouseenter=el.onfocus=()=>note(i);el.onblur=el.onmouseleave=()=>note(month()-1)});
 note(month()-1);
}
const palette=[['#eee9ff','#5a43bc'],['#dff4f2','#126b64'],['#e4edff','#365cac'],['#fff0da','#a25b05'],['#f8e5f1','#963f7b']];
function badge(c){
 const [bg,fg]=palette[book.cities.indexOf(c)%palette.length];
 return '<span class="badge" style="--tint:'+bg+';--tone:'+fg+'">'+esc((/^[A-Za-z]/.test(c.name)?c.name.slice(0,2):c.name.slice(0,1)).toUpperCase())+'</span>';
}
function nextSort(key){
 if(key!==sortKey)return 'descending';
 if(sortDirection==='descending')return 'ascending';
 if(key==='mo'&&sortDirection==='ascending')return 'activity';
 return 'descending';
}
function byCity(){
 // This list also switches the chart. Keep the other venues available.
 const data=book.cities.map(c=>({c,mo:balance(period,c.city),yr:balance(year(),c.city),all:balance('',c.city)}));
 data.sort((a,b)=>{
  const x=a[sortKey],y=b[sortKey];
  if(x.any!==y.any)return x.any?-1:1;
  if(sortDirection==='activity')return Math.abs(y.n)-Math.abs(x.n);
  return sortDirection==='ascending'?x.n-y.n:y.n-x.n;
 });
 $('qty').textContent=data.length+' 家';
 $('venues').querySelectorAll('[data-sort]').forEach(button=>{
  const key=button.dataset.sort,header=button.parentElement;
  if(key===sortKey)header.setAttribute('aria-sort',sortDirection==='activity'?'other':sortDirection);
  else header.removeAttribute('aria-sort');
  const action={descending:'由高到低',ascending:'由低到高',activity:'依盈虧絕對值由大到小'};
  button.title=button.textContent+' · 點選後'+action[nextSort(key)]+'排序';
 });
 const cell=v=>'<td class="metric">'+(v.any?figure(v.n):'—')+'</td>';
 $('cityRows').innerHTML=data.map(({c,mo,yr,all})=>'<tr data-venue="'+c.city+'">'+
  '<td><button class="name" data-chart="'+c.city+'" aria-controls="graph total calendar" aria-label="'+esc(c.name)+'">'+badge(c)+'<span>'+esc(c.name)+'</span></button></td>'+
  cell(mo)+cell(yr)+cell(all)+'<td class="count">'+mo.count+'</td>'+
  '<td><div class="city-actions"><button class="text" data-info="'+c.city+'" aria-label="查看'+esc(c.name)+'明細">明細</button>'+
  '<button class="plain pen" data-add="'+c.city+'" title="記一筆" aria-label="在'+esc(c.name)+'記一筆">'+ico('pen')+'</button></div></td></tr>'
 ).join('');
 markCity();
}
function markCity(){
 for(const row of $('cityRows').rows){
  const selected=site===row.dataset.venue,button=row.querySelector('[data-chart]');
  row.classList.toggle('selected',selected);
  button.setAttribute('aria-pressed',String(selected));
  button.title=selected?'顯示全部娛樂城':'查看'+name(row.dataset.venue)+'的盈虧圖表';
 }
}
function calendar(){
 $('calendarTitle').textContent=site?name(site)+' · 每日盈虧':'每日盈虧';
 const start=new Date(period+'-01T00:00:00Z').getUTCDay(),len=new Date(Date.UTC(+year(),month(),0)).getUTCDate();
 const compact=(n,narrow)=>{
   if(masked)return '••';
   const value=Math.abs(n)/100;
   if(value<(narrow?1000:10000))return amount(n);
   const sign=n<0?'−':'+';
   for(const [unit,suffix,limit] of [[1e3,'千',10],[1e4,'萬',10000],[1e8,'億',10000],[1e12,'兆',Infinity]]){
     const scaled=value/unit,rounded=Number(scaled.toFixed(narrow&&scaled>=100?0:1));
     if(rounded<limit)return sign+rounded+suffix;
   }
 };
 let html='日一二三四五六'.split('').map(s=>'<span>'+s+'</span>').join('')+'<div></div>'.repeat(start);
 for(let d=1;d<=len;d++){
   const ds=period+'-'+pad(d),a=rows(ds,site),n=sum(a),label=ds+' '+(a.length?amount(n):'新增紀錄');
   const wide=a.length?compact(n,false):'',small=a.length?compact(n,true):'';
   const value=wide===small?wide:'<span class="cal-wide">'+wide+'</span><span class="cal-small">'+small+'</span>';
   html+='<button class="cell '+tone(n)+(calendarDay===ds?' today':'')+'" data-date="'+ds+'" title="'+label+'" aria-label="'+label+'"><span>'+d+'</span><b>'+value+'</b></button>';
 }
 $('calendar').innerHTML=html;
 const b=balance(period,site);
 $('mini').innerHTML='<div class="split"><span>已記至每日 · '+b.count+' 筆</span>'+figure(b.days)+'</div><div class="split"><span>尚未分配至每日</span>'+figure(b.residue)+'</div><p>點日期可記帳或查看明細。空白日期尚未登錄。</p>';
}
function item(r){
 return '<div class="item"><div><b>'+esc(name(r.city))+'</b><small>'+r.date+' · '+(r.allocated?'原結餘拆分':'新增盈虧')+(r.note?' · '+esc(r.note):'')+'</small></div>'+figure(r.amount)+'<button class="plain pen" data-edit="'+r.id+'" aria-label="編輯紀錄">'+ico('pen')+'</button></div>';
}
const newest=(a,b)=>b.date.localeCompare(a.date)||b.updated-a.updated;
function daily(){
 const a=rows(period,site).sort(newest),b=balance(period,site);
 $('records').textContent=a.length+' 筆';
 $('dayList').innerHTML='<div class="footnote">每日合計 '+figure(b.days)+'　·　尚未分配至每日 '+figure(b.residue)+'</div>'+(a.length?[...new Set(a.map(r=>r.date))].map(date=>{
 const list=a.filter(r=>r.date===date);
 return '<div class="datebox split"><span>'+date+'　'+list.length+' 筆</span>'+figure(sum(list))+'</div>'+list.map(item).join('');
 }).join(''):'<div class="empty"><h3>本月還沒有逐日紀錄</h3>原月結保留在報表總覽，補登舊帳可選「從原結餘拆出」。<br><button class="primary" data-add="'+site+'">記一筆</button></div>');
}
function annual(){
 const months=Array.from({length:12},(_,i)=>year()+'-'+pad(i+1)),cities=venues();
 const years=[...new Set([...book.bases,...book.rows].map(r=>r.date.slice(0,4)).concat(year(),calendarDay.slice(0,4)))].sort();
 $('years').innerHTML='<div class="alltime">歷年累計 '+figure(balance('',site).n)+'</div>'+years.map(y=>'<button data-year="'+y+'" class="'+(y===year()?'chosen':'')+'">'+y+' 年（民國 '+(+y-1911)+'） '+figure(balance(y,site).n)+'</button>').join('');
 const line=c=>{const v=balance(year(),c);return '<td>'+figure(v.n)+'</td><td>'+figure(v.residue-months.reduce((a,m)=>a+balance(m,c).residue,0))+'</td>'+months.map(m=>{
   const b=balance(m,c);
   return '<td><button class="plain" data-goto="'+m+'" data-site="'+c+'">'+(b.any?figure(b.n):'—')+'</button></td>';
 }).join('')};
 $('matrix').innerHTML='<div class="scroller"><table><thead><tr><th>娛樂城</th><th>全年淨盈虧</th><th>未分配至月份</th>'+months.map((m,i)=>'<th>'+(i+1)+' 月</th>').join('')+'</tr></thead><tbody>'+cities.map(c=>'<tr><td><button class="name" data-info="'+c.city+'">'+esc(c.name)+'</button></td>'+line(c.city)+'</tr>').join('')+'</tbody><tfoot><tr><td>合計</td>'+line(site)+'</tr></tfoot></table></div><div class="footnote">點選金額可切回該月。只有年度合計的舊帳會列在「未分配至月份」。</div>';
}
function render({keepList=false}={}){
 if(!book)return;
 if(site&&!name(site))site='';
 $('body').hidden=false;$('busy').hidden=true;$('new').disabled=$('download').disabled=false;
 $('venue').innerHTML=options(site,true);$('period').value=period;$('dateText').textContent=human(cut());
 $('headline').textContent={home:'每月總覽',days:'每日紀錄',year:'年度總覽'}[tab];
 document.querySelectorAll('nav [data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-pressed',b.dataset.tab===tab)});
 const annualView=tab==='year',v=balance(cut(),site),last=balance(annualView?String(+year()-1):shift(-1),site);
 $('heroTitle').textContent=(site?name(site)+' · ':'')+(annualView?'全年淨盈虧':'本月淨盈虧');
 $('total').textContent=amount(v.n);
 $('compare').textContent=last.any&&v.any?'較上'+(annualView?'年':'月')+'　'+amount(v.n-last.n):v.any?'已記錄 '+v.count+' 筆每日盈虧':'本期尚無紀錄';
 if(site){
  $('sub1').textContent=annualView?'上年淨盈虧':'本年累計';
  $('sub2').textContent='總累積';
  const subtotal=annualView?last:balance(year(),site);
  $('positive').textContent=subtotal.any?amount(subtotal.n):'—';
  $('negative').textContent=amount(balance('',site).n);
 }else{
  const vals=book.cities.map(c=>balance(cut(),c.city).n);
  $('sub1').textContent='獲利站合計';
  $('sub2').textContent='虧損站合計';
  $('positive').textContent=amount(vals.reduce((n,x)=>n+Math.max(0,x),0));
  $('negative').textContent=amount(vals.reduce((n,x)=>n+Math.min(0,x),0));
 }
 $('hide').innerHTML=ico(masked?'off':'eye');
 $('overview').hidden=tab!=='home';$('daily').hidden=tab!=='days';$('year').hidden=!annualView;
 chart();
 if(tab==='home'){if(keepList)markCity();else byCity();calendar()}else if(tab==='days')daily();else annual();
}

const dlg=$('dialog');
const primary=t=>'<button class="primary" type="submit">'+t+'</button>';
const field=(t,s)=>'<label class="field">'+t+s+'</label>';
const choice=(id,html)=>'<span class="choice"><select id="'+id+'">'+html+'</select></span>';
function modal(title,content,buttons,op=null){
 $('dialogTitle').textContent=title;$('fields').innerHTML=content;$('actions').innerHTML=buttons;
 activeForm=op;$('message').hidden=true;
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
}
function amountField(value){
 signed=value<0?-1:1;
 return field('盈虧金額','<span class="amount"><button type="button" data-sign="1" class="toggle pos '+(signed===1?'active':'')+'">獲利</button><button type="button" data-sign="-1" class="toggle neg '+(signed===-1?'active':'')+'">虧損</button><input id="cash" inputmode="decimal" autocomplete="off" placeholder="輸入金額" required maxlength="18" value="'+(value==null?'':Math.abs(value)/100)+'"></span>');
}
function modeSelect(initial){
 const b=base($('dt').value,$('city').value);
 const el=$('allocated'),old=initial??(el.value==='split');
 el.innerHTML='<option value="extra">新增盈虧，計入總額</option>'+(b?'<option value="split">從原結餘拆出</option>':'');
 el.value=b&&old?'split':'extra';el.disabled=!b;
 $('hint').textContent=b?(el.value==='split'?'這筆已包含在原'+(b.date.length===4?'年':'月')+'結 '+amount(b.amount)+'，只補上日期，原合計不變。':'這筆會加到現有結餘。若已計入原表，請選「從原結餘拆出」。'):'當期沒有原結餘，這筆會計入當月及全年合計。';
}
function edit(city=site,date=firstDate(),r=null){
 const selected=city||book.cities[0].city;
 modal(r?'編輯每日紀錄':'記一筆',
 field('日期','<input type="date" id="dt" min="2000-01-01" max="2099-12-31" value="'+date+'" required>')+
 '<div class="field">娛樂城<div class="inline">'+choice('city',options(selected))+'<button type="button" data-action="venue" aria-label="新增娛樂城">'+ico('add')+'</button></div></div>'+
 amountField(r?.amount)+field('入帳方式',choice('allocated',''))+
 '<div id="hint" class="soft"></div><br>'+field('備註（選填）','<input id="note" maxlength="120" autocomplete="off" value="'+esc(r?.note)+'" placeholder="例如：晚間結算">'),
 (r?'<button type="button" class="danger" data-remove="'+r.id+'">刪除</button>':'')+primary('儲存紀錄'),{op:'put',id:r?.id??null});
 modeSelect(!!r?.allocated);
 for(const k of ['city','dt','allocated'])$(k).onchange=()=>modeSelect();
 $('cash').oninput=negativeInput;
}
function negativeInput(){
 if($('cash').value.trimStart().startsWith('-'))setSign(-1);
}
function setSign(n){
 signed=n;
 document.querySelectorAll('[data-sign]').forEach(b=>{b.classList.toggle('active',+b.dataset.sign===n);b.setAttribute('aria-pressed',+b.dataset.sign===n)});
 $('cash').value=$('cash').value.replace(/^\s*[+-]/,'');
}
function info(c){
 const p=cut(),b=balance(p,c),original=base(period,c),list=rows(p,c).sort(newest);
 modal(name(c)+' · '+human(p),'<div class="soft split">本期淨盈虧 '+figure(b.n)+'</div>'+
 (original?'<div class="split"><span>'+esc(human(original.date))+' 原結餘　'+figure(original.amount)+'</span><button type="button" class="text" data-base="'+c+'">修改原結餘</button></div>':'')+
 '<p class="desc">逐日合計 '+figure(b.days)+'　未分配 '+figure(b.residue)+'</p>'+
 (list.map(item).join('')||'<p class="empty">本期尚無逐日紀錄</p>'),'<button type="button" class="primary" data-add="'+c+'">記一筆</button>');
}
function showDate(d){
 const a=rows(d,site).sort(newest);
 if(!a.length){edit(site,d);return}
 modal(d,'<div class="soft split">當日盈虧 '+figure(sum(a))+'</div>'+a.map(item).join(''),'<button type="button" data-newdate="'+d+'" class="primary">當日再記一筆</button>');
}
function editBase(c){
 const b=base(period,c);
 modal('修改原結餘','<p class="desc">'+esc(name(c))+'　'+human(b.date)+'</p>'+amountField(b.amount)+'<div class="soft">這是從試算表帶入的原始合計。另行新增的每日盈虧會保留，原 Google 試算表不會變動。</div>',primary('儲存原結餘'),{op:'base',city:c,date:b.date});
 $('cash').oninput=negativeInput;
}
let draft=null;
function newCity(){
 draft=activeForm?.op==='put'&&dlg.open?{date:$('dt').value,city:$('city').value,amount:$('cash').value,note:$('note').value,sign:signed,id:activeForm.id,allocated:$('allocated').value==='split'}:null;
 modal('新增娛樂城',field('娛樂城名稱','<input id="newName" autocomplete="off" maxlength="35" required placeholder="輸入簡稱">'),(draft?'<button type="button" data-back="1">返回</button>':'')+primary('新增娛樂城'),{op:'venue'});
}
function restore(c){
 const t=draft;draft=null;
 edit(c||t.city,t.date,book.rows.find(r=>r.id===t.id));
 $('cash').value=t.amount;$('note').value=t.note;setSign(t.sign);modeSelect(t.allocated);
}
function getCash(){
 const v=$('cash').value.normalize('NFKC').replaceAll(',','').trim();
 if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(v))throw Error('請輸入正確金額，最多兩位小數。');
 return Math.round(Number(v)*100)*signed;
}
$('form').onsubmit=async e=>{
 e.preventDefault();if(!activeForm||saving)return;
 const data={...activeForm};
 $('message').hidden=true;
 try{
  if(data.op==='put')Object.assign(data,{city:$('city').value,date:$('dt').value,allocated:$('allocated').value==='split',note:$('note').value.trim()});
  if(['base','put'].includes(data.op))data.amount=getCash();
  if(data.op==='venue')data.name=$('newName').value.trim();
  saving=true;dlg.querySelectorAll('button,input,select').forEach(b=>b.disabled=true);
  const result=await api(data);
  book=result;warning();dlg.close();
  if(data.op==='put'){period=data.date.slice(0,7);if(site)site=data.city}
  if(data.op==='venue'&&draft){render();restore(book.cities.at(-1).city);return}
  if(data.op==='venue'){site=book.cities.at(-1).city}
  render();announce(data.op==='remove'?'紀錄已刪除':'已儲存並同步至共用帳本');
 }catch(err){
  $('message').textContent=err.message;$('message').hidden=false;
  if(['conflict','uncertain'].includes(err.code))checkOnClose=true;
 }
 finally{saving=false;dlg.querySelectorAll('button,input,select').forEach(b=>b.disabled=false);if($('allocated'))modeSelect()}
};
dlg.oncancel=e=>{if(saving)e.preventDefault()};
dlg.onclose=()=>{
 if(checkOnClose){checkOnClose=false;refresh(true)}
 else if(rollCalendar()&&navigator.onLine)refresh();
};
$('close').onclick=()=>{if(!saving)dlg.close()};
$('hide').onclick=()=>{masked=!masked;render()};
$('sync').onclick=()=>book?refresh(true):openBook();
$('new').onclick=()=>edit();
$('period').onchange=()=>{if($('period').validity.valid&&$('period').value){period=$('period').value;render()}};
function selectVenue(id){
 site=id;
 render({keepList:true});
}
$('venue').onchange=()=>selectVenue($('venue').value);
$('clearSite').onclick=()=>{
 selectVenue('');
 $('venue').focus({preventScroll:true});
};
$('cityRows').onclick=e=>{
 const row=e.target.closest('tr[data-venue]');
 if(!row||e.target.closest('.city-actions')||saving)return;
 const id=row.dataset.venue;
 selectVenue(site===id?'':id);
 // On a phone the calendar and table sit below the entire chart.
 const top=document.querySelector('.top');
 if(e.detail&&top.getBoundingClientRect().top<0)top.scrollIntoView({block:'start'});
};
for(const k of ['next','prev'])$(k).onclick=()=>{const v=shift((k==='next'?1:-1)*(tab==='year'?12:1));if(v>='2000-01'&&v<='2099-12'){period=v;render()}};
document.querySelector('.period label').onclick=()=>{try{$('period').showPicker()}catch{}};
document.addEventListener('click',e=>{
 const d=e.target.closest('button')?.dataset;
 if(!book||!d||saving)return;
 if(d.sort){
  sortDirection=nextSort(d.sort);sortKey=d.sort;
  byCity();$('venues').querySelector('.scroller').scrollTop=0;
 }
 else if(d.tab){tab=d.tab;render()}
 else if(d.year){period=d.year+period.slice(4);render()}
 else if(d.month||d.goto){period=d.goto||year()+'-'+pad(d.month);if(d.goto!==undefined)site=d.site;tab='home';render();window.scrollTo(0,0)}
 else if(d.action==='venue')newCity();
 else if(d.back)restore();
 else if(d.info)info(d.info);
 else if(d.base)editBase(d.base);
 else if(d.sign)setSign(+d.sign);
 else if(d.newdate)edit(site,d.newdate);
 else if(d.date)showDate(d.date);
 else if(d.add!==undefined)edit(d.add);
 else if(d.edit){const r=book.rows.find(x=>x.id===d.edit);edit(r.city,r.date,r)}
 else if(d.remove){
  const r=book.rows.find(x=>x.id===d.remove);
  modal('確認刪除紀錄','<p>'+esc(r.date)+'　'+esc(name(r.city))+'　'+figure(r.amount)+'</p><p class="desc">刪除後，所有裝置都會同步更新。</p>','<button type="button" data-edit="'+r.id+'">取消</button>'+primary('確認刪除'),{op:'remove',id:r.id});
 }
});
$('download').onclick=()=>{
 const cell=v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":'')+String(v).replaceAll('"','""')+'"';
 const a=[['期間','娛樂城','類型','金額','計入總盈虧','備註'],...book.bases.map(b=>[b.date,name(b.city),'原結餘',b.amount/100,b.amount/100,'']),
 ...book.rows.slice().sort(newest).map(r=>[r.date,name(r.city),r.allocated?'原結餘拆分':'新增盈虧',r.amount/100,r.allocated?0:r.amount/100,r.note])];
 const url=URL.createObjectURL(new Blob(['\ufeff',a.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='盈虧手帳-'+today()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
};
async function openBook(){
 if(reading||book)return;
 reading=true;
 $('busy').hidden=false;
 $('state').textContent='連線中';
 try{
  const initial=await sync.read();
  rollCalendar();
  book=initial;
  render();warning();
 }catch(e){
  book=undefined;
  warning('無法載入共用帳本，請按上方雲朵重新連線。');
  $('busy').hidden=true;
 }finally{reading=false}
}
function update(){
 if(!navigator.onLine){rollCalendar();return}
 return book?refresh():openBook();
}
window.addEventListener('focus',update);
window.addEventListener('pageshow',e=>{if(e.persisted)update()});
window.addEventListener('online',update);
window.addEventListener('offline',()=>warning('網路已中斷。重新連線後再儲存。'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
setInterval(()=>{if(!document.hidden)update()},15000);
scheduleMidnight();
openBook();
})();

(()=>{'use strict';
const tag=document.currentScript, game=tag.dataset.game, prefix='volgar.pikabu.'+game+'.';
if(!/^(cargo|pizza|lombard|ocean|fishing)$/.test(game))throw Error('Missing game identifier');
const embedded=window.parent!==window, html=document.documentElement;
const emit=(m)=>{ const el=document.getElementById('pkb-save-status'); if(!el)return;
 el.hidden=!m; el.textContent=m;
};
let sdk=null, locked=false, readFailed=false, notice='', readyGame;
const gameReady=new Promise(r=>{readyGame=r;});
Object.defineProperty(window,'PikabuGameReady',{value:readyGame});
const lock=(m)=>{locked=true;status(m);const el=document.getElementById('pkb-save-status');if(el){el.setAttribute('role','alert');el.dataset.locked='1';}
 window.dispatchEvent(new Event('pikabu-session-locked'));
};
const status=(m)=>{notice=m;emit(m);};
const write=(k,v,del)=>{k=prefix+String(k);if(!sdk){if(del)localStorage.removeItem(k);else localStorage.setItem(k,String(v));return;}
 if(locked||readFailed)throw Error('Cloud save is locked');
 if(del){sdk.storage.remove(k);return;}
 const next=String(v);
 if(sdk.storage.get(k)===next)return;
 const projected={...sdk.storage.getAll(),[k]:next};
 if(new TextEncoder().encode(JSON.stringify(projected)).length>195000){status('Облачное хранилище заполнено. Последнее изменение не записано.');throw Error('Cloud save quota');}
 sdk.storage.set(k,next);
};
const store=Object.freeze({
 get cloud(){return Boolean(sdk)},get locked(){return locked||readFailed},
 getItem(k){if(locked||readFailed)throw Error('Cloud save is locked');
  k=prefix+String(k);
  let v;
  try{v=sdk?sdk.storage.get(k):localStorage.getItem(k)}catch(e){readFailed=true;throw e}
  if(v==null)return null;
  return typeof v==='string'?v:'';
 },
 pending(){if(sdk&&!locked&&!readFailed)status('Облачное сохранение ожидает подтверждения.')},
 unconfirmed(){if(sdk&&!locked&&!readFailed)status('Облачное сохранение не подтверждено. Не закрывайте игру, пока соединение не восстановится.')},
 setItem(k,v){write(k,v,false)},removeItem(k){write(k,null,true)},
 async importOne(k,v){
  if(!sdk){write(k,v,false);return true;}
  if(locked)return false;
  const previous=store.getItem(k);
  if(!await store.confirm()||locked)return false;
  write(k,v,false);
  try{if(await store.confirm()&&!locked)return true;}catch{}
  if(!locked){
   const full=prefix+String(k);
   try{if(previous===null)sdk.storage.remove(full);else sdk.storage.set(full,previous);}catch{}
   lock('Импорт не подтверждён облаком. Перезагрузите игру и проверьте прогресс перед новой попыткой.');
  }
  return false;
 },
  async confirm(){if(locked||readFailed)return false;if(!sdk)return true;try{const r=await sdk.storage.flush();if(locked||readFailed)return false;if(r?.success===true){status('');return true;}onError(r?.reason);return false;}catch{store.unconfirmed();return false;}}
});
Object.defineProperty(window,'PikabuSave',{value:store});
function onError(r){if(r==='REVISION_CONFLICT'){lock('Прогресс изменён в другой сессии. Перезагрузите игру перед продолжением.');}
 else status('Облачное сохранение не подтверждено. Не закрывайте игру, пока соединение не восстановится.');}
function script(src,type){return new Promise((ok,no)=>{const s=document.createElement('script');if(type)s.type=type;s.src=src;s.onload=ok;s.onerror=()=>no(Error('Script load: '+src));document.head.append(s);});}
function timed(task,ms){let t;return Promise.race([Promise.resolve().then(task),new Promise((_,no)=>{t=setTimeout(()=>no(Error('SDK timeout')),ms);})]).finally(()=>clearTimeout(t));}
async function boot(){
 if(embedded){
  try{const found=await timed(async()=>{if(!window.PkbSDK)await script('https://games.pikabu.ru/sdk/sdk.js');return window.PkbSDK.init();},4300);
    if(!found?.storage?.getAll||!found?.storage?.get||!found?.storage?.set||!found?.storage?.remove||!found?.storage?.flush||!found?.gameStarted)throw Error('Incomplete SDK');
    sdk=found;
    try{const data=sdk.storage.getAll();if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Bad cloud data');}
    catch{readFailed=true;status('Не удалось прочитать облачное сохранение. Прогресс не перезаписан.');}
    sdk.on('storageSaveError',onError);
    const id=sdk.player?.id;
    sdk.on('userAuthorized',player=>{if(player?.id!==id){lock('Аккаунт изменился. Перезагрузите игру для загрузки своего прогресса.');}});
  }catch{if(sdk){readFailed=true;status('Не удалось прочитать облачное сохранение. Прогресс не перезаписан.');}else status('Облако недоступно. Эта сессия сохраняется только в браузере.');}
 }
 html.dataset.pikabuStorage=sdk?'cloud':'local';
 if(notice)emit(notice);
 for(const sc of document.querySelectorAll('script[data-pkb-source]'))await script(sc.dataset.pkbSource,sc.dataset.pkbType);
 if(document.readyState!=='complete')await new Promise(r=>window.addEventListener('load',r,{once:true}));
 if(await timed(()=>gameReady,12000)===false){html.dataset.pikabuReady='blocked';return;}
 await new Promise(r=>{let done=false;const settle=()=>{if(!done){done=true;r();}};requestAnimationFrame(()=>requestAnimationFrame(settle));setTimeout(settle,300);});
 html.dataset.pikabuReady='1';
 if(sdk)try{await sdk.gameStarted();}catch{status('Пикабу не подтвердил готовность игры.');}
}
boot().catch(err=>{html.dataset.pikabuReady='error';status('Не удалось загрузить игру. Обновите страницу.');console.error(err);});
})();
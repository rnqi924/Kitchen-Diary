'use strict';
(() => {
  const KEY = 'kitchenDiary.recipes.v1';
  const CATEGORIES = ['和食','洋食','中華','おやつ','飲み物','その他'];
  const DIFFICULTIES = ['かんたん','ふつう','むずかしい'];
  const SYMBOLS = {'和食':'🍚','洋食':'🍽','中華':'🥢','おやつ':'🫖','飲み物':'☕','その他':'🌿'};
  const main = document.getElementById('main');
  const modal = document.getElementById('modal');
  const toast = document.getElementById('toast');
  let recipes = readRecipes();
  let tab = 'recipes';
  let detailId = null;
  let editId = null;
  let toastTimer = null;
  const search = {keyword:'', ingredients:'', category:'すべて', difficulty:'すべて', favorite:false, match:'all', sort:'newest'};

  const h = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const normalized = value => String(value || '').normalize('NFKC').toLocaleLowerCase('ja-JP').replace(/[\s\u3000]+/g,'');
  const get = id => recipes.find(r => r.id === id);
  const pad = n => String(n).padStart(2,'0');
  const dateDisplay = value => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日`;
  };
  const newId = () => globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  function cleanRecipe(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !raw.name.trim()) return null;
    const text = (v,n) => String(typeof v === 'string' || typeof v === 'number' ? v : '').slice(0,n);
    return {
      id: text(raw.id,110) || newId(),
      name: text(raw.name,120).trim(),
      category: CATEGORIES.includes(raw.category) ? raw.category : 'その他',
      difficulty: DIFFICULTIES.includes(raw.difficulty) ? raw.difficulty : 'ふつう',
      time: raw.time === '' || raw.time == null ? '' : (Number.isInteger(Number(raw.time)) && Number(raw.time) >= 1 && Number(raw.time) <= 1440 ? Number(raw.time) : ''),
      servings: text(raw.servings,60),
      ingredients: text(raw.ingredients,10000),
      steps: text(raw.steps,30000),
      memo: text(raw.memo,10000),
      favorite: raw.favorite === true,
      createdAt: text(raw.createdAt,40) || new Date().toISOString(),
      updatedAt: text(raw.updatedAt,40) || new Date().toISOString()
    };
  }
  function readRecipes() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(parsed) ? parsed.map(cleanRecipe).filter(Boolean) : [];
    } catch { return []; }
  }
  function commit(next) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); recipes = next; return true; }
    catch { window.alert('保存できませんでした。iPhoneの空き容量やSafariの保存設定を確認してください。'); return false; }
  }
  function openTab(next) {
    tab = next; detailId = null; editId = null;
    render(); window.scrollTo(0,0);
  }
  function setDetail(id) {
    if (!get(id)) return;
    detailId = id; editId = null; tab = 'recipes';
    render(); window.scrollTo(0,0);
  }
  function setEdit(id) {
    if (!get(id)) return;
    editId = id; detailId = null; tab = 'add';
    render(); window.scrollTo(0,0);
  }
  function render() {
    for (const button of document.querySelectorAll('[data-tab]')) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('is-active',active);
      if (active) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');
    }
    if (tab === 'recipes') main.innerHTML = detailId ? viewDetail(detailId) : viewRecipes();
    else if (tab === 'search') main.innerHTML = viewSearch();
    else if (tab === 'add') main.innerHTML = viewEditor();
    else if (tab === 'favorites') main.innerHTML = viewFavorites();
    else main.innerHTML = viewSettings();
  }
  const title = text => `<h1 class="page-title">${h(text)}</h1>`;
  function recipeCard(recipe) {
    const sym = SYMBOLS[recipe.category] || '🌿';
    const extra = recipe.time ? `<span class="mini-tag">${h(recipe.time)}分</span>` : '';
    return `<div class="recipe-card">
      <button type="button" class="recipe-open" data-action="open" data-id="${h(recipe.id)}" aria-label="${h(recipe.name)}の詳細を見る">
        <span class="recipe-thumb" aria-hidden="true">${sym}</span><span class="recipe-copy">
          <span class="recipe-name">${h(recipe.name)}</span><span class="recipe-info"><span class="mini-tag">${h(recipe.category)}</span><span class="mini-tag">${h(recipe.difficulty)}</span>${extra}</span>
        </span>
      </button>
      <button type="button" data-action="favorite" data-id="${h(recipe.id)}" class="fav-btn ${recipe.favorite?'is-fav':''}" aria-label="${h(recipe.name)}を${recipe.favorite?'お気に入りから外す':'お気に入りに入れる'}" aria-pressed="${recipe.favorite}">${recipe.favorite?'♥':'♡'}</button>
    </div>`;
  }
  function viewRecipes() {
    const recent = [...recipes].sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return `${title('レシピ')}
      <div class="heading-row"><span class="subtle">わたしのレシピ帳 <strong>${recipes.length}</strong> 件</span><button class="btn minor" type="button" data-action="go" data-to="search">さがす ›</button></div>
      ${recent.length ? recent.map(recipeCard).join('') : `<div class="card empty"><span class="empty-symbol">🌿</span>まだレシピがありません。<br>好きな味を、少しずつ集めていこうね。</div>`}
      <div style="margin-top:18px"><button type="button" class="btn primary wide" data-action="go" data-to="add">＋ 新しいレシピを登録</button></div>
      ${recent.length ? `<p class="note center">レシピをタップすると、材料や作り方が開くよ。</p>` : ''}`;
  }
  function searchable() {
    const tokens = search.ingredients.split(/[、,，+＋\n]+/).map(t=>normalized(t)).filter(Boolean);
    let results = recipes.filter(r => {
      if (search.category !== 'すべて' && r.category !== search.category) return false;
      if (search.difficulty !== 'すべて' && r.difficulty !== search.difficulty) return false;
      if (search.favorite && !r.favorite) return false;
      if (search.keyword && !normalized(`${r.name} ${r.memo}`).includes(normalized(search.keyword))) return false;
      if (tokens.length) {
        const food = normalized(r.ingredients);
        if (search.match === 'all' ? !tokens.every(t=>food.includes(t)) : !tokens.some(t=>food.includes(t))) return false;
      }
      return true;
    });
    if (search.sort === 'name') results.sort((a,b)=>a.name.localeCompare(b.name,'ja'));
    else if (search.sort === 'oldest') results.sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)));
    else results.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    return results;
  }
  function resultsHTML() {
    const results = searchable();
    return `<div class="heading-row"><h2 class="section-title" style="margin-bottom:0">検索結果</h2><span class="subtle">${results.length}件</span></div>
      ${results.length ? results.map(recipeCard).join('') : `<div class="card empty">${recipes.length ? '条件に合うレシピが見つかりませんでした。<br>条件を変えて探してみてね。':'レシピを登録すると、ここで探せるようになるよ。'}</div>`}`;
  }
  function chips(options, key, current) {
    return `<div class="chips" role="group" aria-label="${key==='category'?'カテゴリ':'難易度'}">${options.map(opt=>`<button type="button" class="chip ${current===opt?'active':''}" data-action="filter" data-key="${h(key)}" data-value="${h(opt)}" aria-pressed="${current===opt}">${h(opt)}</button>`).join('')}</div>`;
  }
  function viewSearch() {
    return `${title('さがす')}
      <div class="card filters">
        <div><label class="field-label" for="search-name" style="margin-top:0">レシピ名・メモから検索</label><input id="search-name" type="search" class="field" placeholder="例：オムライス" data-search="keyword" value="${h(search.keyword)}" autocomplete="off"></div>
        <div><div class="filter-label">カテゴリ</div>${chips(['すべて',...CATEGORIES],'category',search.category)}</div>
        <div><div class="filter-label">難易度</div>${chips(['すべて',...DIFFICULTIES],'difficulty',search.difficulty)}</div>
        <div><label class="field-label" for="search-ingredients">食材で検索（複数指定OK）</label><textarea id="search-ingredients" class="field" style="min-height:64px" placeholder="例：卵、玉ねぎ" data-search="ingredients">${h(search.ingredients)}</textarea><p class="field-hint">「、」や「,」で区切って入力してね。</p></div>
        <div class="chips"><button type="button" class="chip ${search.match==='all'?'active':''}" data-action="match" data-value="all" aria-pressed="${search.match==='all'}">すべて含む</button><button type="button" class="chip ${search.match==='any'?'active':''}" data-action="match" data-value="any" aria-pressed="${search.match==='any'}">どれか含む</button></div>
        <label class="checkline"><input type="checkbox" id="search-fav" data-search="favorite" ${search.favorite?'checked':''}>♡ お気に入りだけ表示</label>
        <div><label class="field-label" for="search-sort">並び順</label><select class="field" id="search-sort" data-search="sort"><option value="newest" ${search.sort==='newest'?'selected':''}>新しい順</option><option value="oldest" ${search.sort==='oldest'?'selected':''}>古い順</option><option value="name" ${search.sort==='name'?'selected':''}>名前順</option></select></div>
        <button type="button" class="btn outline" data-action="reset-search">条件をクリア</button>
      </div>
      <div id="search-results" aria-live="polite" style="margin-top:12px">${resultsHTML()}</div>`;
  }
  function viewFavorites() {
    const liked = [...recipes].filter(r=>r.favorite).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    return `${title('お気に入り')}
      <div class="heading-row"><span class="subtle">お気に入り <strong>${liked.length}</strong> 件</span><button type="button" class="btn minor" data-action="go" data-to="search">さがす ›</button></div>
      ${liked.length ? liked.map(recipeCard).join('') : `<div class="card empty"><span class="empty-symbol">♡</span>まだお気に入りはありません。<br>レシピの♡を押して、好きな味を集めてね。</div>`}`;
  }
  function optionList(list, chosen) { return list.map(v=>`<option value="${h(v)}" ${chosen===v?'selected':''}>${h(v)}</option>`).join(''); }
  function viewEditor() {
    const r = editId ? get(editId) : null;
    const v = (key) => h(r ? r[key] : '');
    return `${title(r?'レシピを編集':'レシピの登録')}
      <form id="recipe-form" class="card" autocomplete="off">
        <label class="field-label" for="recipe-name" style="margin-top:0">レシピ名 <span class="required">＊</span></label>
        <input id="recipe-name" class="field" name="name" required maxlength="120" placeholder="例：肉じゃが" value="${v('name')}">
        <div class="field-grid">
          <div><label class="field-label" for="recipe-category">カテゴリ <span class="required">＊</span></label><select class="field" name="category" id="recipe-category" required>${optionList(CATEGORIES,r?.category||'和食')}</select></div>
          <div><label class="field-label" for="recipe-difficulty">難易度 <span class="required">＊</span></label><select class="field" name="difficulty" id="recipe-difficulty" required>${optionList(DIFFICULTIES,r?.difficulty||'かんたん')}</select></div>
        </div>
        <div class="field-grid">
          <div><label class="field-label" for="recipe-servings">何人分？（任意）</label><input id="recipe-servings" name="servings" class="field" maxlength="60" placeholder="例：2人分" value="${v('servings')}"></div>
          <div><label class="field-label" for="recipe-time">調理時間・分（任意）</label><input id="recipe-time" name="time" class="field" type="number" min="1" max="1440" step="1" placeholder="例：20" value="${v('time')}"></div>
        </div>
        <label class="field-label" for="recipe-ingredients">材料・分量 <span class="required">＊</span></label><textarea name="ingredients" id="recipe-ingredients" class="field large" required maxlength="10000" placeholder="卵 … 2個&#10;玉ねぎ … 1個&#10;しょうゆ … 大さじ1">${v('ingredients')}</textarea><p class="field-hint">食材検索は、ここに書いた材料から探すよ。</p>
        <label class="field-label" for="recipe-steps">作り方 <span class="required">＊</span></label><textarea name="steps" id="recipe-steps" class="field large" required maxlength="30000" placeholder="1. 材料を切る&#10;2. フライパンで炒める&#10;3. 味つけする">${v('steps')}</textarea>
        <label class="field-label" for="recipe-memo">メモ（任意）</label><textarea name="memo" id="recipe-memo" class="field" maxlength="10000" placeholder="次は少し薄味に。">${v('memo')}</textarea>
        <label class="checkline"><input type="checkbox" name="favorite" ${r?.favorite?'checked':''}>♡ お気に入りに登録する</label>
        <button type="submit" class="btn primary wide">${r?'変更を保存':'このレシピを保存'}</button>
        ${r?`<button type="button" class="btn minor wide" data-action="open" data-id="${h(r.id)}" style="margin-top:8px">編集をやめる</button>`:''}
      </form><p class="note center">登録したレシピは、この端末のブラウザ内に保存されるよ。</p>`;
  }
  function viewDetail(id) {
    const r = get(id);
    if (!r) { detailId=null; return viewRecipes(); }
    return `<div class="detail-header"><button type="button" class="back" data-action="go" data-to="recipes">‹ レシピ一覧へ</button><button type="button" class="btn minor" data-action="edit" data-id="${h(r.id)}">✎ 編集する</button></div>
      <div class="card">
        <div class="row"><span class="mini-tag">${h(r.category)}</span><button class="fav-btn ${r.favorite?'is-fav':''}" type="button" data-action="favorite" data-id="${h(r.id)}" aria-label="お気に入り${r.favorite?'を解除':'に登録'}" aria-pressed="${r.favorite}">${r.favorite?'♥':'♡'}</button></div>
        <h1 class="detail-title">${h(r.name)}</h1>
        <div class="detail-meta">${h(r.difficulty)}${r.time?' ・ '+h(r.time)+'分':''}${r.servings?' ・ '+h(r.servings):''}</div>
        <section class="detail-section"><h3>材料</h3><p class="detail-copy">${h(r.ingredients)}</p></section>
        <section class="detail-section"><h3>作り方</h3><p class="detail-copy">${h(r.steps)}</p></section>
        ${r.memo?`<section class="detail-section"><h3>メモ</h3><p class="detail-copy">${h(r.memo)}</p></section>`:''}
        <p class="subtle" style="margin-top:20px">登録日：${h(dateDisplay(r.createdAt))}</p>
      </div>
      <div class="actions" style="margin-top:16px"><button type="button" class="btn outline" data-action="edit" data-id="${h(r.id)}">編集</button><button type="button" class="btn danger" data-action="delete" data-id="${h(r.id)}">削除する</button></div>`;
  }
  function viewSettings() {
    return `${title('設定')}
      <div class="card">
        <div class="setting-item"><div class="row"><strong style="font-weight:500">保存したレシピ</strong><span class="subtle">${recipes.length}件</span></div><p class="note">レシピはこの端末・このブラウザの中に保存されるよ。GitHubには登録内容を送らない設計です。</p></div>
        <div class="setting-item"><div class="section-title" style="margin:0 0 8px">バックアップ</div><p class="note">機種変更やSafariのデータ削除に備えて、定期的に保存してね。</p><button type="button" class="btn primary wide" data-action="export">レシピのバックアップを保存</button></div>
        <div class="setting-item"><div class="section-title" style="margin:0 0 8px">バックアップから復元</div><p class="note">復元すると、この端末にあるレシピ一覧をバックアップの内容に置き換えるよ。確認画面を表示します。</p><button type="button" class="btn outline wide" data-action="choose-import">バックアップファイルを選ぶ</button><input id="restore-file" type="file" accept=".json,application/json" hidden></div>
        <div class="setting-item"><div class="section-title" style="margin:0 0 8px">Kitchen Diary</div><p class="note">たいせつなレシピを、ひとつずつ。<br>Diaryの姉妹アプリ / Version 1.0</p></div>
      </div>
      <p class="note">※ ブラウザの履歴・Webサイトデータの削除や、ホーム画面アプリの削除などで記録が失われる場合があります。別の端末とは自動同期されません。</p>`;
  }
  function refreshResults() { const root=document.getElementById('search-results'); if(root)root.innerHTML=resultsHTML(); }

  function closeModal() { modal.hidden=true; modal.innerHTML=''; }
  function showModal(titleText, message, yes, yesText='削除する') {
    modal.innerHTML=`<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-title"><h2 id="modal-title" class="modal-title">${h(titleText)}</h2><p class="center note">${h(message)}</p><div class="modal-buttons"><button type="button" class="btn outline" id="modal-cancel">やめる</button><button type="button" class="btn ${yesText==='削除する'?'danger':'primary'}" id="modal-confirm">${h(yesText)}</button></div></div>`;
    modal.hidden=false;
    document.getElementById('modal-cancel').addEventListener('click',closeModal,{once:true});
    document.getElementById('modal-confirm').addEventListener('click',()=>{closeModal();yes();},{once:true});
    document.getElementById('modal-cancel').focus();
  }
  function showToast(message,undo) {
    clearTimeout(toastTimer);
    toast.innerHTML=''; const span=document.createElement('span');span.textContent=message;toast.appendChild(span);
    if (undo) { const btn=document.createElement('button');btn.type='button';btn.textContent='元に戻す';btn.addEventListener('click',()=>{toast.hidden=true;undo();});toast.appendChild(btn); }
    toast.hidden=false;
    toastTimer=setTimeout(()=>{toast.hidden=true;toast.innerHTML='';},8000);
  }
  function doDelete(id) {
    const index=recipes.findIndex(r=>r.id===id);
    if(index<0)return;
    const removed=recipes[index];
    if (!commit(recipes.filter(r=>r.id!==id)))return;
    detailId=null;render(); window.scrollTo(0,0);
    showToast('レシピを削除しました',()=>{
      const next=[...recipes];next.splice(Math.min(index,next.length),0,removed);
      if(commit(next)){setDetail(removed.id);showToast('元に戻しました');}
    });
  }
  function doFavorite(id) {
    const r=get(id);if(!r)return;
    if (!commit(recipes.map(x=>x.id===id?{...x,favorite:!x.favorite,updatedAt:new Date().toISOString()}:x)))return;
    render();
    showToast(r.favorite?'お気に入りから外しました':'お気に入りに登録しました');
  }
  function submitRecipe(form) {
    const data=new FormData(form);
    const name=String(data.get('name')||'').trim();
    const ingredients=String(data.get('ingredients')||'').trim();
    const steps=String(data.get('steps')||'').trim();
    if(!name||!ingredients||!steps){window.alert('レシピ名、材料、作り方を入力してね。');return;}
    const timeRaw=String(data.get('time')||'').trim();
    const time=timeRaw===''?'':Number(timeRaw);
    if(time!==''&&(!Number.isInteger(time)||time<1||time>1440)){window.alert('調理時間は1〜1440分で入力してね。');return;}
    const existing=editId?get(editId):null;
    const now=new Date().toISOString();
    const recipe=cleanRecipe({
      id:existing?.id||newId(),name,ingredients,steps,
      category:data.get('category'),difficulty:data.get('difficulty'),
      time,servings:data.get('servings'),memo:data.get('memo'),
      favorite:data.has('favorite'),createdAt:existing?.createdAt||now,updatedAt:now
    });
    if(!recipe)return;
    const next=existing?recipes.map(r=>r.id===existing.id?recipe:r):[...recipes,recipe];
    if(!commit(next))return;
    editId=null;setDetail(recipe.id);showToast(existing?'レシピを更新しました':'レシピを登録しました');
  }
  async function exportBackup() {
    try {
      const content=JSON.stringify({app:'Kitchen Diary',version:1,exportedAt:new Date().toISOString(),recipes},null,2);
      const blob=new Blob([content],{type:'application/json;charset=utf-8'});
      const file=`kitchen-diary-backup-${new Date().getFullYear()}-${pad(new Date().getMonth()+1)}-${pad(new Date().getDate())}.json`;
      if(navigator.share && navigator.canShare){
        const shareFile=new File([blob],file,{type:'application/json'});
        if(navigator.canShare({files:[shareFile]})){
          try{await navigator.share({files:[shareFile],title:'Kitchen Diary バックアップ'});showToast('共有先にバックアップを保存してね');return;}
          catch(err){if(err.name==='AbortError')return;}
        }
      }
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');a.href=url;a.download=file;document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      showToast('バックアップを書き出しました');
    }catch{window.alert('バックアップを書き出せませんでした。');}
  }
  async function restoreBackup(file) {
    if(!file)return;
    if(file.size>5*1024*1024){window.alert('ファイルが大きすぎます（上限5MB）。');return;}
    try {
      const raw=JSON.parse(await file.text());
      if(!raw||!['Kitchen Diary','kitchen Diary'].includes(raw.app)||raw.version!==1||!Array.isArray(raw.recipes)||raw.recipes.length>3000)throw Error('invalid');
      const valid=raw.recipes.map(cleanRecipe);
      if(valid.some(r=>!r))throw Error('invalid');
      const ids=new Set(valid.map(r=>r.id)); if(ids.size!==valid.length)throw Error('invalid');
      showModal('バックアップを復元しますか？',`現在の${recipes.length}件を、バックアップの${valid.length}件で置き換えます。続ける前に現在のバックアップを取ることをおすすめします。`,()=>{
        if(commit(valid)){openTab('recipes');showToast('バックアップを復元しました');}
      },'復元する');
    }catch{window.alert('Kitchen Diaryのバックアップファイルを読み込めませんでした。');}
  }
  document.querySelectorAll('[data-tab]').forEach(button=>button.addEventListener('click',()=>openTab(button.dataset.tab)));
  main.addEventListener('click',event=>{
    const button=event.target.closest('button[data-action]');if(!button)return;
    const {action,id,to,value,key}=button.dataset;
    if(action==='go')openTab(to);
    if(action==='open')setDetail(id);
    if(action==='edit')setEdit(id);
    if(action==='favorite')doFavorite(id);
    if(action==='delete'){
      const r=get(id);if(!r)return;
      showModal('このレシピを削除しますか？',`「${r.name}」を削除します。削除直後は「元に戻す」を押せます。`,()=>doDelete(id));
    }
    if(action==='filter'&&['category','difficulty'].includes(key)){
      search[key]=value;render();
    }
    if(action==='match'&&['all','any'].includes(value)){
      search.match=value;render();
    }
    if(action==='reset-search'){
      Object.assign(search,{keyword:'',ingredients:'',category:'すべて',difficulty:'すべて',favorite:false,match:'all',sort:'newest'});render();
    }
    if(action==='export')exportBackup();
    if(action==='choose-import')document.getElementById('restore-file')?.click();
  });
  main.addEventListener('input',event=>{
    const field=event.target.dataset.search;
    if(!field || field==='sort'||field==='favorite')return;
    search[field]=event.target.value;refreshResults();
  });
  main.addEventListener('change',event=>{
    const field=event.target.dataset.search;
    if(field==='sort') {search.sort=event.target.value;refreshResults();}
    if(field==='favorite'){search.favorite=event.target.checked;refreshResults();}
    if(event.target.id==='restore-file'){
      restoreBackup(event.target.files?.[0]);event.target.value='';
    }
  });
  main.addEventListener('submit',event=>{
    if(event.target.id==='recipe-form'){event.preventDefault();submitRecipe(event.target);}
  });
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)closeModal();});
  if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
  render();
})();

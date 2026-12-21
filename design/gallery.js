export const normalizeSearch=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/ł/g,'l').replace(/đ/g,'d').replace(/ß/g,'ss').replace(/[-_]/g,' ');

// Shared visual vocabulary for the USB and single-image pickers.
const wallpaperGallery = (() => {
  const words = {
"de":"Bildergalerie|Alle|Maria|Jesus|Geheimnisse|Pfarrei|Malerisch|Grafisch|Übernehmen|Leeren|Schließen|Freudenreiche|Lichtreiche|Schmerzhafte|Glorreiche|Barmherziger Jesus|Bild auswählen|Eigenes Paket|Auswahl|Bilder|Heilige|Hl. Carlo Acutis|Hl. Johannes Paul II.|Hl. Faustina Kowalska|Hl. Bernadette Soubirous|Hl. Thérèse von Lisieux|Hl. Don Bosco|Hl. Pater Pio|Hl. Mutter Teresa|Hl. Maximilian Kolbe|Hl. Maximilian Kolbe · Auschwitz|Hl. Josef von Nazaret|Hl. Petrus|Hl. Paulus|Hl. Maria Magdalena|Hl. Augustinus von Hippo|Hl. Nikolaus von Myra|Hl. Benedikt von Nursia|Hl. Franz von Assisi|Hl. Antonius von Padua|Hl. Klara von Assisi|Hl. Katharina von Siena|Hl. Teresa von Ávila|Hl. Adalbert von Prag|Hl. Hedwig von Polen|Hl. Stanislaus von Krakau|Keine Bilder für diesen Stil.",
"pl":"Galeria tapet|Wszystkie|Maryja|Jezus|Tajemnice|Parafia|Malarskie|Graficzne|Zastosuj|Wyczyść|Zamknij|Radosne|Światła|Bolesne|Chwalebne|Jezus Miłosierny|Wybierz tapetę|Własny zestaw|Wybrane|Obrazy|Święci|św. Carlo Acutis|św. Jan Paweł II|św. Faustyna Kowalska|św. Bernadetta Soubirous|św. Teresa z Lisieux|św. Jan Bosko|św. Ojciec Pio|św. Matka Teresa|św. Maksymilian Kolbe|św. Maksymilian Kolbe · Auschwitz|św. Józef z Nazaretu|św. Piotr Apostoł|św. Paweł Apostoł|św. Maria Magdalena|św. Augustyn z Hippony|św. Mikołaj z Miry|św. Benedykt z Nursji|św. Franciszek z Asyżu|św. Antoni z Padwy|św. Klara z Asyżu|św. Katarzyna ze Sieny|św. Teresa z Ávili|św. Wojciech|św. Jadwiga Królowa|św. Stanisław ze Szczepanowa|Brak obrazów w tym stylu.",
"en":"Wallpaper gallery|All|Mary|Jesus|Mysteries|Parish|Painted|Graphic|Apply|Clear|Close|Joyful|Luminous|Sorrowful|Glorious|Divine Mercy|Select wallpaper|Custom package|Selected|Images|Saints|St. Carlo Acutis|St. John Paul II|St. Faustina Kowalska|St. Bernadette Soubirous|St. Thérèse of Lisieux|St. John Bosco|St. Padre Pio|St. Mother Teresa|St. Maximilian Kolbe|St. Maximilian Kolbe · Auschwitz|St. Joseph of Nazareth|St. Peter the Apostle|St. Paul the Apostle|St. Mary Magdalene|St. Augustine of Hippo|St. Nicholas of Myra|St. Benedict of Nursia|St. Francis of Assisi|St. Anthony of Padua|St. Clare of Assisi|St. Catherine of Siena|St. Teresa of Ávila|St. Adalbert of Prague|St. Jadwiga of Poland|St. Stanislaus of Kraków|No pictures match the selected style.",
"fr":"Galerie de fonds|Tous|Marie|Jésus|Mystères|Paroisse|Peinture|Graphique|Appliquer|Effacer|Fermer|Joyeux|Lumineux|Douloureux|Glorieux|Jésus miséricordieux|Choisir une image|Lot personnalisé|Sélection|Images|Saints|St Carlo Acutis|St Jean-Paul II|Ste Faustine Kowalska|Ste Bernadette Soubirous|Ste Thérèse de Lisieux|St Jean Bosco|St Padre Pio|Ste Mère Teresa|St Maximilien Kolbe|St Maximilien Kolbe · Auschwitz|St Joseph de Nazareth|St Pierre apôtre|St Paul apôtre|Ste Marie Madeleine|St Augustin d’Hippone|St Nicolas de Myre|St Benoît de Nursie|St François d’Assise|St Antoine de Padoue|Ste Claire d’Assise|Ste Catherine de Sienne|Ste Thérèse d’Avila|St Adalbert de Prague|Ste Hedwige de Pologne|St Stanislas de Cracovie|Aucune image dans ce style.",
"it":"Galleria sfondi|Tutti|Maria|Gesù|Misteri|Parrocchia|Pittorico|Grafico|Applica|Svuota|Chiudi|Gaudiosi|Luminosi|Dolorosi|Gloriosi|Gesù misericordioso|Scegli sfondo|Pacchetto personalizzato|Selezione|Immagini|Santi|S. Carlo Acutis|S. Giovanni Paolo II|S. Faustina Kowalska|S. Bernadette Soubirous|S. Teresa di Lisieux|S. Don Bosco|S. Padre Pio|S. Madre Teresa|S. Massimiliano Kolbe|S. Massimiliano Kolbe · Auschwitz|S. Giuseppe di Nazaret|S. Pietro apostolo|S. Paolo apostolo|S. Maria Maddalena|S. Agostino d’Ippona|S. Nicola di Mira|S. Benedetto da Norcia|S. Francesco d’Assisi|S. Antonio di Padova|S. Chiara d’Assisi|S. Caterina da Siena|S. Teresa d’Avila|S. Adalberto di Praga|S. Edvige di Polonia|S. Stanislao di Cracovia|Nessuna immagine in questo stile.",
"es":"Galería de fondos|Todos|María|Jesús|Misterios|Parroquia|Pictórico|Gráfico|Aplicar|Vaciar|Cerrar|Gozosos|Luminosos|Dolorosos|Gloriosos|Jesús misericordioso|Elegir fondo|Paquete personalizado|Selección|Imágenes|Santos|S. Carlo Acutis|S. Juan Pablo II|Sta. Faustina Kowalska|Sta. Bernadette Soubirous|Sta. Teresa de Lisieux|S. Juan Bosco|S. Padre Pío|Sta. Madre Teresa|S. Maximiliano Kolbe|S. Maximiliano Kolbe · Auschwitz|S. José de Nazaret|S. Pedro apóstol|S. Pablo apóstol|Sta. María Magdalena|S. Agustín de Hipona|S. Nicolás de Mira|S. Benito de Nursia|S. Francisco de Asís|S. Antonio de Padua|Sta. Clara de Asís|Sta. Catalina de Siena|Sta. Teresa de Ávila|S. Adalberto de Praga|Sta. Eduviges de Polonia|S. Estanislao de Cracovia|No hay imágenes de este estilo.",
"pt":"Galeria de fundos|Todos|Maria|Jesus|Mistérios|Paróquia|Pintura|Gráfico|Aplicar|Limpar|Fechar|Gozosos|Luminosos|Dolorosos|Gloriosos|Jesus misericordioso|Escolher fundo|Pacote personalizado|Seleção|Imagens|Santos|S. Carlo Acutis|S. João Paulo II|Sta. Faustina Kowalska|Sta. Bernadette Soubirous|Sta. Teresa de Lisieux|S. João Bosco|S. Padre Pio|Sta. Madre Teresa|S. Maximiliano Kolbe|S. Maximiliano Kolbe · Auschwitz|S. José de Nazaré|S. Pedro Apóstolo|S. Paulo Apóstolo|Sta. Maria Madalena|S. Agostinho de Hipona|S. Nicolau de Mira|S. Bento de Núrsia|S. Francisco de Assis|S. António de Pádua|Sta. Clara de Assis|Sta. Catarina de Sena|Sta. Teresa de Ávila|S. Adalberto de Praga|Sta. Jadwiga da Polónia|S. Estanislau de Cracóvia|Não há imagens neste estilo."
};
  const labels = () => (words[document.documentElement.lang] || words.en).split('|');
  const saints = ['acutis', 'jp2', 'faustina', 'bernadette', 'therese', 'bosco', 'pio', 'teresa', 'kolbe', 'kolbe41',
    'joseph', 'peter', 'paul', 'magdalene', 'augustine', 'nicholas', 'benedict', 'francis', 'anthony', 'clare', 'catherine', 'avila', 'adalbert', 'jadwiga', 'stanislaus'];
  const mysteries = ['joyful','luminous','sorrowful','glorious'];
  const names = {fatima:'Fátima', guadalupe:'Guadalupe', czestochowa:'Częstochowa',
    medjugorje:'Međugorje', neviges:'Neviges', lasalette:'La Salette',
    gietrzwald:'Gietrzwałd', lourdes:'Lourdes', pmkdus:'PMK Düsseldorf'};
  let catalog = new Map();
  function setCatalog(items) {
    catalog = new Map(items.map(item=>[item.id,item]));
  }
  function describe(item) {
    const key = item.id.replace(/-g$/, '-graphic');
    item = catalog.get(key) ?? item;
    const id = item.id.replace(/(-graphic|-g)$/, '');
    const saint = saints.indexOf(id);
    if (saint >= 0) return {name:labels()[21+saint], category:20, style:id===item.id ? 6 : 7};
    const i = mysteries.indexOf(id);
    const category = item.category==='saints' ? 20 : i>=0 ? 4 : id==='jezus' || item.category==='jesus' ? 3 : item.category==='mary' || (names[id] && id!=='pmkdus') ? 2 : 5;
    const t = labels();
    const name = i>=0 ? t[i+11] : id==='jezus' ? t[15] : names[id] || item.names?.[document.documentElement.lang] || item.name || item.label;
    return {name,category,style:id===item.id ? 6 : 7};
  }
  async function loadCategories() {
    try {
      const response = await fetch('https://raw.githubusercontent.com/drlechk/smartrosary-wallpaper/main/categories.json',
        {cache:'no-cache',signal:AbortSignal.timeout(4200)});
      if (response.ok) {
        const groups = categoryRows(await response.json());
        if (groups.length) return groups;
      }
    } catch { /* Continue with the offline labels. */ }
    return [];
  }
  function categoryRows(data) {
    if (data?.version!==1 || !Array.isArray(data.categories)) return [];
    const seen=new Set(['all']);
    return data.categories.filter(row=>{
      if(!/^[a-z][a-z0-9_-]*$/.test(row?.id||'') || seen.has(row.id) ||
        typeof row.names?.en!=='string' || (row.include && !Array.isArray(row.include)))return false;
      seen.add(row.id);
      return true;
    });
  }
  const articleLabels = {
    de: ["Mehr erfahren", "Über diese Gruppe"],
    en: ["Learn more", "About this group"],
    pl: ["Dowiedz się więcej", "O tej grupie"],
    fr: ["En savoir plus", "À propos de ce groupe"],
    es: ["Más información", "Sobre este grupo"],
    pt: ["Saber mais", "Sobre este grupo"],
    it: ["Scopri di più", "Su questo gruppo"],
  };
  function officialArticle(url) {
    if (typeof url !== 'string' || !/^https:\/\/(?:www\.causesanti\.va\/it\/santi-e-beati\/[a-z0-9-]+|www\.vaticannews\.va\/(?:it|en|de|es|fr|pt|pl)\/[a-z0-9\/-]+|www\.vatican\.va\/news_services\/liturgy\/saints\/[a-z0-9_-]+)\.html$/.test(url)) return;
    const source = url.startsWith('https://www.vaticannews.va/') ? 'Vatican News' :
      url.startsWith('https://www.causesanti.va/') ? 'causesanti.va' : 'vatican.va';
    const lang = source === 'vatican.va' ? 'es' : url.split('/')[3];
    return {url, source, lang};
  }
  function show({items,categories=[],round,initial=[],defaults=[],limit=1,apply,error}) {
    const t=labels(), multi=limit>1;
    const selected=new Set(initial);
    const dialog=document.createElement('dialog');
    dialog.className='wall-gallery';
    dialog.setAttribute('aria-label',t[0]);
    const make=(parent,tag,text='',cls='')=>{
      const node=document.createElement(tag);
      node.className=cls;
      node.textContent=text;
      if(tag==='button') node.type='button';
      parent.append(node);
      return node;
    };
    const head=make(dialog,'header');
    make(head,'h2',t[0]);
    const close=make(head,'button','×');
    close.setAttribute('aria-label',t[10]);
    close.onclick=()=>dialog.close();
    const filters=make(dialog,'div','','wg-filters');
    const tabs=[];
    const groups = categories.length ? categories :
      ['mary','jesus','mysteries','saints','community'].map((id,i)=>({id,names:{en:t[[2,3,4,20,5][i]]}}));
    const language=document.documentElement.lang.split('-')[0];
    let category='all';
    const searchLabels={
      de:['Motiv suchen','Keine passenden Bilder'],en:['Search wallpapers','No matching wallpapers'],
      pl:['Szukaj motywu','Brak pasujących obrazów'],fr:['Rechercher un motif','Aucune image correspondante'],
      es:['Buscar imágenes','No hay imágenes coincidentes'],pt:['Pesquisar imagens','Nenhuma imagem encontrada'],
      it:['Cerca immagini','Nessuna immagine trovata']
    };
    const [prompt,noResults]=searchLabels[language] || searchLabels.en;
    const search=make(filters,'input','','wg-search');
    search.type='search';
    search.placeholder=prompt;
    search.setAttribute('aria-label',prompt);
    search.oninput=filter;
    const picker=make(filters,'select','','wg-category');
    const categoryLabels={en:'Category',de:'Kategorie',pl:'Kategoria',fr:'Catégorie',es:'Categoría',it:'Categoria',pt:'Categoria',la:'Genus'};
    picker.setAttribute('aria-label',categoryLabels[language] || categoryLabels.en);
    picker.onchange=()=>{category=picker.value;filter()};
    for(const {id:i,names} of [{id:'all',names:{en:t[1]}},...groups]){
      const label=names[language] || names.en;
      const option=make(picker,'option',label);
      option.value=i;
      const b=make(filters,'button',label);
      const badge=make(b,'b','','wg-count');
      badge.setAttribute('aria-hidden','true');
      tabs.push({button:b,id:i,badge,label,option});
      b.onclick=()=>{category=i;filter()};
    }
    const styles=make(filters,'div','','wg-styles');
    styles.setAttribute('role','group');
    styles.setAttribute('aria-label',t[6]+' / '+t[7]);
    const checks=new Map();
    for (const id of [6,7]) {
      const label=make(styles,'label');
      const box=make(label,'input');
      box.type='checkbox';
      box.checked=true;
      label.append(t[id]);
      checks.set(id,box);
      box.onchange=filter;
    }
    const content=make(dialog,'div','','wg-content');
    const grid=make(content,'div','','wg-grid');
    const side=make(content,'aside');
    const hero=make(side,'img');
    hero.alt='';
    const title=make(side,'strong');
    const article=make(side,'a','','wg-article');
    article.target='_blank';
    article.rel='noopener noreferrer';
    const meter=make(side,'progress');
    meter.max=limit;
    meter.hidden=!multi;
    const count=make(side,'span');
    count.setAttribute('aria-live','polite');
    const tray=make(side,'div','','wg-tray');
    const actions=make(dialog,'footer');
    const message=make(actions,'span');
    message.setAttribute('role','alert');
    if(multi){
      if(defaults.length) make(actions,'button','Quick Start · '+defaults.length).onclick=()=>{
        selected.clear();defaults.forEach(id=>selected.add(id));preview(items.find(i=>i.id===defaults[0]));update();
      };
      make(actions,'button',t[9]).onclick=()=>{selected.clear();update()};
    }
    const submit=make(actions,'button',multi?t[8]:t[16],'wg-primary');
    const cards=[];
    const empty=make(grid,'p',t[21+saints.length],'wg-empty');
    empty.setAttribute('role','status');
    function preview(item){
      const page=officialArticle(item?.infoUrl);
      article.hidden=!page;
      article.removeAttribute('href');
      article.textContent='';
      hero.onclick=null;
      hero.classList.toggle('wg-linked',!!page);
      hero.hidden=title.hidden=!item;
      if(!item)return;
      hero.src=item.fullUrl||item.url;
      const info=describe(item);
      title.textContent=info.name+' · '+t[info.style];
      if(page){
        const text=(articleLabels[language] || articleLabels.en)[item.infoGroup?1:0];
        article.href=page.url;
        article.hreflang=page.lang;
        article.textContent=text+' · '+page.source+' ('+page.lang.toUpperCase()+') ↗';
        article.setAttribute('aria-label',info.name+' · '+article.textContent);
        hero.onclick=()=>article.click();
      }
    }
    function filter(){
      const counts=new Map();
      const terms=normalizeSearch(search.value).split(/\s+/).filter(Boolean);
      empty.textContent=terms.length ? noResults : t[21+saints.length];
      for(const row of cards) {
        const {info,keywords}=row;
        row.matches=checks.get(info.style).checked && terms.every(word=>keywords.includes(word));
        if(!row.matches)continue;
        for(const id of info.groups)counts.set(id,(counts.get(id)||0)+1);
      }
      picker.value=category;
      for(const {button,id,badge,label,option} of tabs){
        button.setAttribute('aria-pressed',String(id===category));
        badge.textContent='('+(counts.get(id)||0)+')';
        option.textContent=label+' '+badge.textContent;
        button.setAttribute('aria-description',badge.textContent+' '+t[19]);
      }
      // At least one style stays visible. Filtering never removes a USB selection.
      for (const [id,box] of checks) box.disabled=!checks.get(id===6?7:6).checked;
      for(const {card,info,matches} of cards) {
        card.hidden=!info.groups.has(category) || !matches;
      }
      const visible=cards.filter(({card})=>!card.hidden);
      empty.hidden=visible.length>0;
      const active=visible.find(({item})=>selected.has(item.id));
      if(!multi && !active) selected.clear();
      preview((active || visible[0])?.item);
      update();
      grid.scrollTop=0;
    }
    function update(){
      for(const {card,item} of cards){
        card.setAttribute('aria-pressed',String(selected.has(item.id)));
        card.disabled=multi && selected.size>=limit && !selected.has(item.id);
      }
      meter.value=selected.size;
      count.textContent=multi?t[18]+' · '+selected.size+' / '+limit:'';
      tray.replaceChildren();
      if(multi)for(const id of selected){
        const item=items.find(a=>a.id===id);
        const b=make(tray,'button');
        b.title=t[9]+' · '+describe(item).name;
        const thumb=make(b,'img');thumb.src=item.fullUrl||item.url;thumb.alt=b.title;
        b.onclick=()=>{selected.delete(id);update()};
      }
      submit.disabled=!selected.size || selected.size>limit;
    }
    if(round)dialog.classList.add('wg-round');
    for(const item of items){
      const info=describe(item);
      const base = item.id.replace(/(-graphic|-g)$/, '');
      const primary = item.category || ({2:'mary',3:'jesus',4:'mysteries',20:'saints',5:'community'})[info.category];
      info.groups = new Set(['all', primary]);
      for(const row of groups)if(row.include?.includes(base))info.groups.add(row.id);
      const card=make(grid,'button','','wg-card');
      const img=make(card,'img');
      img.alt='';img.loading='lazy';img.src=item.fullUrl||item.url;
      make(card,'strong',info.name);
      make(card,'small',t[info.style]);
      card.onclick=()=>{
        preview(item);
        if(!multi)selected.clear();
        if(selected.has(item.id))selected.delete(item.id);
        else selected.add(item.id);
        update();
      };
      const keywords=normalizeSearch([info.name,item.label,item.id,...Object.values(item.names || {}),
        ...tabs.filter(tab=>tab.id!=='all' && info.groups.has(tab.id)).map(tab=>tab.label)].join(' '));
      cards.push({item,card,info,keywords});
    }
    submit.onclick=async()=>{
      message.textContent='';submit.disabled=true;
      dialog.inert=true;
      try{
        await apply([...selected].map(id=>items.find(item=>item.id===id)));
        dialog.close();
      }catch(e){message.textContent=error;console.error(e)}
      finally{dialog.inert=false;update()}
    };
    dialog.oncancel=e=>{if(dialog.inert)e.preventDefault()};
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    filter();dialog.showModal();
  }
  return {labels,describe,loadCategories,show,setCatalog};
})();

export {wallpaperGallery};

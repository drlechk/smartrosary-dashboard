// Shared visual vocabulary for the USB and single-image pickers.
const wallpaperGallery = (() => {
  const words = {
"de":"Bildergalerie|Alle|Maria|Jesus|Geheimnisse|Gemeinde|Malerisch|Grafisch|Übernehmen|Leeren|Schließen|Freudenreiche|Lichtreiche|Schmerzhafte|Glorreiche|Barmherziger Jesus|Bild auswählen|Eigenes Paket|Auswahl|Bilder|Heilige|Carlo Acutis|Johannes Paul II.|Faustina Kowalska|Bernadette Soubirous|Thérèse von Lisieux|Don Bosco|Pater Pio|Mutter Teresa|Maximilian Kolbe|Maximilian Kolbe · Auschwitz|Josef von Nazaret|Petrus|Paulus|Maria Magdalena|Augustinus von Hippo|Nikolaus von Myra|Benedikt von Nursia|Franz von Assisi|Antonius von Padua|Klara von Assisi|Katharina von Siena|Teresa von Ávila|Adalbert von Prag|Hedwig von Polen|Stanislaus von Krakau|Keine Bilder für diesen Stil.",
"pl":"Galeria tapet|Wszystkie|Maryja|Jezus|Tajemnice|Wspólnota|Malarskie|Graficzne|Zastosuj|Wyczyść|Zamknij|Radosne|Światła|Bolesne|Chwalebne|Jezus Miłosierny|Wybierz tapetę|Własny zestaw|Wybrane|Obrazy|Święci|Carlo Acutis|Jan Paweł II|Faustyna Kowalska|Bernadetta Soubirous|Teresa z Lisieux|Jan Bosko|Ojciec Pio|Matka Teresa|Maksymilian Kolbe|Maksymilian Kolbe · Auschwitz|Józef z Nazaretu|Piotr Apostoł|Paweł Apostoł|Maria Magdalena|Augustyn z Hippony|Mikołaj z Miry|Benedykt z Nursji|Franciszek z Asyżu|Antoni z Padwy|Klara z Asyżu|Katarzyna ze Sieny|Teresa z Ávili|Wojciech|Jadwiga Królowa|Stanisław ze Szczepanowa|Brak obrazów w tym stylu.",
"en":"Wallpaper gallery|All|Mary|Jesus|Mysteries|Community|Painted|Graphic|Apply|Clear|Close|Joyful|Luminous|Sorrowful|Glorious|Divine Mercy|Select wallpaper|Custom package|Selected|Images|Saints|Carlo Acutis|John Paul II|Faustina Kowalska|Bernadette Soubirous|Thérèse of Lisieux|John Bosco|Padre Pio|Mother Teresa|Maximilian Kolbe|Maximilian Kolbe · Auschwitz|Joseph of Nazareth|Peter the Apostle|Paul the Apostle|Mary Magdalene|Augustine of Hippo|Nicholas of Myra|Benedict of Nursia|Francis of Assisi|Anthony of Padua|Clare of Assisi|Catherine of Siena|Teresa of Ávila|Adalbert of Prague|Jadwiga of Poland|Stanislaus of Kraków|No pictures match the selected style.",
"fr":"Galerie de fonds|Tous|Marie|Jésus|Mystères|Communauté|Peinture|Graphique|Appliquer|Effacer|Fermer|Joyeux|Lumineux|Douloureux|Glorieux|Jésus miséricordieux|Choisir une image|Lot personnalisé|Sélection|Images|Saints|Carlo Acutis|Jean-Paul II|Faustine Kowalska|Bernadette Soubirous|Thérèse de Lisieux|Jean Bosco|Padre Pio|Mère Teresa|Maximilien Kolbe|Maximilien Kolbe · Auschwitz|Joseph de Nazareth|Pierre apôtre|Paul apôtre|Marie Madeleine|Augustin d’Hippone|Nicolas de Myre|Benoît de Nursie|François d’Assise|Antoine de Padoue|Claire d’Assise|Catherine de Sienne|Thérèse d’Avila|Adalbert de Prague|Hedwige de Pologne|Stanislas de Cracovie|Aucune image dans ce style.",
"it":"Galleria sfondi|Tutti|Maria|Gesù|Misteri|Comunità|Pittorico|Grafico|Applica|Svuota|Chiudi|Gaudiosi|Luminosi|Dolorosi|Gloriosi|Gesù misericordioso|Scegli sfondo|Pacchetto personalizzato|Selezione|Immagini|Santi|Carlo Acutis|Giovanni Paolo II|Faustina Kowalska|Bernadette Soubirous|Teresa di Lisieux|Don Bosco|Padre Pio|Madre Teresa|Massimiliano Kolbe|Massimiliano Kolbe · Auschwitz|Giuseppe di Nazaret|Pietro apostolo|Paolo apostolo|Maria Maddalena|Agostino d’Ippona|Nicola di Mira|Benedetto da Norcia|Francesco d’Assisi|Antonio di Padova|Chiara d’Assisi|Caterina da Siena|Teresa d’Avila|Adalberto di Praga|Edvige di Polonia|Stanislao di Cracovia|Nessuna immagine in questo stile.",
"es":"Galería de fondos|Todos|María|Jesús|Misterios|Comunidad|Pictórico|Gráfico|Aplicar|Vaciar|Cerrar|Gozosos|Luminosos|Dolorosos|Gloriosos|Jesús misericordioso|Elegir fondo|Paquete personalizado|Selección|Imágenes|Santos|Carlo Acutis|Juan Pablo II|Faustina Kowalska|Bernadette Soubirous|Teresa de Lisieux|Juan Bosco|Padre Pío|Madre Teresa|Maximiliano Kolbe|Maximiliano Kolbe · Auschwitz|José de Nazaret|Pedro apóstol|Pablo apóstol|María Magdalena|Agustín de Hipona|Nicolás de Mira|Benito de Nursia|Francisco de Asís|Antonio de Padua|Clara de Asís|Catalina de Siena|Teresa de Ávila|Adalberto de Praga|Eduviges de Polonia|Estanislao de Cracovia|No hay imágenes de este estilo.",
"pt":"Galeria de fundos|Todos|Maria|Jesus|Mistérios|Comunidade|Pintura|Gráfico|Aplicar|Limpar|Fechar|Gozosos|Luminosos|Dolorosos|Gloriosos|Jesus misericordioso|Escolher fundo|Pacote personalizado|Seleção|Imagens|Santos|Carlo Acutis|João Paulo II|Faustina Kowalska|Bernadette Soubirous|Teresa de Lisieux|João Bosco|Padre Pio|Madre Teresa|Maximiliano Kolbe|Maximiliano Kolbe · Auschwitz|José de Nazaré|Pedro Apóstolo|Paulo Apóstolo|Maria Madalena|Agostinho de Hipona|Nicolau de Mira|Bento de Núrsia|Francisco de Assis|António de Pádua|Clara de Assis|Catarina de Sena|Teresa de Ávila|Adalberto de Praga|Jadwiga da Polónia|Estanislau de Cracóvia|Não há imagens neste estilo."
};
  const labels = () => (words[document.documentElement.lang] || words.en).split('|');
  const saints = ['acutis', 'jp2', 'faustina', 'bernadette', 'therese', 'bosco', 'pio', 'teresa', 'kolbe', 'kolbe41',
    'joseph', 'peter', 'paul', 'magdalene', 'augustine', 'nicholas', 'benedict', 'francis', 'anthony', 'clare', 'catherine', 'avila', 'adalbert', 'jadwiga', 'stanislaus'];
  const mysteries = ['joyful','luminous','sorrowful','glorious'];
  const names = {fatima:'Fátima', guadalupe:'Guadalupe', czestochowa:'Częstochowa',
    medjugorje:'Međugorje', neviges:'Neviges', lasalette:'La Salette',
    gietrzwald:'Gietrzwałd', lourdes:'Lourdes', pmkdus:'PMK Düsseldorf'};
  function describe(item) {
    const id = item.id.replace(/(-graphic|-g)$/, '');
    const saint = saints.indexOf(id);
    if (saint >= 0) return {name:labels()[21+saint], category:20, style:id===item.id ? 6 : 7};
    const i = mysteries.indexOf(id);
    const category = i>=0 ? 4 : id==='jezus' ? 3 : item.category==='mary' || (names[id] && id!=='pmkdus') ? 2 : 5;
    const t = labels();
    const name = i>=0 ? t[i+11] : id==='jezus' ? t[15] : names[id] || item.name || item.label;
    return {name,category,style:id===item.id ? 6 : 7};
  }
  function show({items,round,initial=[],defaults=[],limit=1,apply,error}) {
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
    let category=1;
    for(const i of [1,2,3,4,20,5]){
      const b=make(filters,'button',t[i]);
      tabs.push({button:b,id:i});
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
      make(actions,'button','Quick Start · 5').onclick=()=>{
        selected.clear();defaults.forEach(id=>selected.add(id));preview(items.find(i=>i.id===defaults[0]));update();
      };
      make(actions,'button',t[9]).onclick=()=>{selected.clear();update()};
    }
    const submit=make(actions,'button',multi?t[8]:t[16],'wg-primary');
    const cards=[];
    const empty=make(grid,'p',t[21+saints.length],'wg-empty');
    empty.setAttribute('role','status');
    function preview(item){
      hero.hidden=title.hidden=!item;
      if(!item)return;
      hero.src=item.fullUrl||item.url;
      const info=describe(item);
      title.textContent=info.name+' · '+t[info.style];
    }
    function filter(){
      tabs.forEach(({button,id})=>button.setAttribute('aria-pressed',String(id===category)));
      // At least one style stays visible. Filtering never removes a USB selection.
      for (const [id,box] of checks) box.disabled=!checks.get(id===6?7:6).checked;
      for(const {card,info} of cards) {
        card.hidden=(category!==1 && category!==info.category) || !checks.get(info.style).checked;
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
      cards.push({item,card,info});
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
  return {labels,describe,show};
})();

export {wallpaperGallery};

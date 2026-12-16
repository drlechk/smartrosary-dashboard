// Shared visual vocabulary for the USB and single-image pickers.
const wallpaperGallery = (() => {
  const words = {
"de":"Bildergalerie|Alle|Maria|Jesus|Geheimnisse|Gemeinde|Malerisch|Grafisch|Übernehmen|Leeren|Schließen|Freudenreiche|Lichtreiche|Schmerzhafte|Glorreiche|Barmherziger Jesus|Bild auswählen|Eigenes Paket|Auswahl|Bilder|Heilige|Carlo Acutis|Johannes Paul II.|Faustina Kowalska|Bernadette Soubirous|Thérèse von Lisieux|Don Bosco|Pater Pio|Mutter Teresa|Maximilian Kolbe",
"pl":"Galeria tapet|Wszystkie|Maryja|Jezus|Tajemnice|Wspólnota|Malarskie|Graficzne|Zastosuj|Wyczyść|Zamknij|Radosne|Światła|Bolesne|Chwalebne|Jezus Miłosierny|Wybierz tapetę|Własny zestaw|Wybrane|Obrazy|Święci|Carlo Acutis|Jan Paweł II|Faustyna Kowalska|Bernadetta Soubirous|Teresa z Lisieux|Jan Bosko|Ojciec Pio|Matka Teresa|Maksymilian Kolbe",
"en":"Wallpaper gallery|All|Mary|Jesus|Mysteries|Community|Painted|Graphic|Apply|Clear|Close|Joyful|Luminous|Sorrowful|Glorious|Divine Mercy|Select wallpaper|Custom package|Selected|Images|Saints|Carlo Acutis|John Paul II|Faustina Kowalska|Bernadette Soubirous|Thérèse of Lisieux|John Bosco|Padre Pio|Mother Teresa|Maximilian Kolbe",
"fr":"Galerie de fonds|Tous|Marie|Jésus|Mystères|Communauté|Peinture|Graphique|Appliquer|Effacer|Fermer|Joyeux|Lumineux|Douloureux|Glorieux|Jésus miséricordieux|Choisir une image|Lot personnalisé|Sélection|Images|Saints|Carlo Acutis|Jean-Paul II|Faustine Kowalska|Bernadette Soubirous|Thérèse de Lisieux|Jean Bosco|Padre Pio|Mère Teresa|Maximilien Kolbe",
"it":"Galleria sfondi|Tutti|Maria|Gesù|Misteri|Comunità|Pittorico|Grafico|Applica|Svuota|Chiudi|Gaudiosi|Luminosi|Dolorosi|Gloriosi|Gesù misericordioso|Scegli sfondo|Pacchetto personalizzato|Selezione|Immagini|Santi|Carlo Acutis|Giovanni Paolo II|Faustina Kowalska|Bernadette Soubirous|Teresa di Lisieux|Don Bosco|Padre Pio|Madre Teresa|Massimiliano Kolbe",
"es":"Galería de fondos|Todos|María|Jesús|Misterios|Comunidad|Pictórico|Gráfico|Aplicar|Vaciar|Cerrar|Gozosos|Luminosos|Dolorosos|Gloriosos|Jesús misericordioso|Elegir fondo|Paquete personalizado|Selección|Imágenes|Santos|Carlo Acutis|Juan Pablo II|Faustina Kowalska|Bernadette Soubirous|Teresa de Lisieux|Juan Bosco|Padre Pío|Madre Teresa|Maximiliano Kolbe",
"pt":"Galeria de fundos|Todos|Maria|Jesus|Mistérios|Comunidade|Pintura|Gráfico|Aplicar|Limpar|Fechar|Gozosos|Luminosos|Dolorosos|Gloriosos|Jesus misericordioso|Escolher fundo|Pacote personalizado|Seleção|Imagens|Santos|Carlo Acutis|João Paulo II|Faustina Kowalska|Bernadette Soubirous|Teresa de Lisieux|João Bosco|Padre Pio|Madre Teresa|Maximiliano Kolbe"
};
  const labels = () => (words[document.documentElement.lang] || words.en).split('|');
  const saints = ['acutis', 'jp2', 'faustina', 'bernadette', 'therese', 'bosco', 'pio', 'teresa', 'kolbe'];
  const mysteries = ['joyful','luminous','sorrowful','glorious'];
  const names = {fatima:'Fátima', guadalupe:'Guadalupe', czestochowa:'Częstochowa',
    medjugorje:'Međugorje', neviges:'Neviges', lasalette:'La Salette',
    gietrzwald:'Gietrzwałd', lourdes:'Lourdes', pmkdus:'PMK Düsseldorf'};
  function describe(item) {
    const id = item.id.replace(/(-graphic|-g)$/, '');
    const saint = saints.indexOf(id);
    if (saint >= 0) return {name:labels()[21+saint], category:20, style:id===item.id ? 6 : 7};
    const i = mysteries.indexOf(id);
    const category = i>=0 ? 4 : id==='jezus' ? 3 : names[id] && id!=='pmkdus' ? 2 : 5;
    const t = labels();
    const name = i>=0 ? t[i+11] : id==='jezus' ? t[15] : names[id] || item.label;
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
    const style=make(filters,'select');
    style.setAttribute('aria-label',t[6]+' / '+t[7]);
    for(const i of [1,6,7])style.add(new Option(t[i],String(i)));
    style.onchange=()=>filter();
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
    function preview(item){
      if(!item)return;
      hero.src=item.fullUrl||item.url;
      title.textContent=describe(item).name;
    }
    function filter(){
      tabs.forEach(({button,id})=>button.setAttribute('aria-pressed',String(id===category)));
      for(const {card,info} of cards)card.hidden=(category!==1 && category!==info.category) ||
        (style.value!=='1' && +style.value!==info.style);
      if(cards.every(({card})=>card.hidden)){
        style.value='1';
        for(const {card,info} of cards)card.hidden=category!==1&&category!==info.category;
      }
      style.disabled=category===5;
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
    preview(items.find(item=>selected.has(item.id))||items[0]);
    filter();update();dialog.showModal();
  }
  return {labels,describe,show};
})();

export {wallpaperGallery};

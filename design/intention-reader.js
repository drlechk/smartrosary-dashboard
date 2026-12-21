// DeviceMenu::showReader, MenuStyle.h and PrayerColors.h. Keep both web editors identical.
(() => {
  const words = {
    de:['Beten','Freudenvolle','Lichtreiche','Schmerzhafte','Glorreiche'],
    en:['Pray','Joyful','Luminous','Sorrowful','Glorious'],
    es:['Rezar','Gozosos','Luminosos','Dolorosos','Gloriosos'],
    fr:['Prier','Joyeux','Lumineux','Douloureux','Glorieux'],
    it:['Prega','Gaudiosi','Luminosi','Dolorosi','Gloriosi'],
    la:['Ora','Gaudiosa','Luminosa','Dolorosa','Gloriosa'],
    pl:['Módl się','Radosne','Światła','Bolesne','Chwalebne'],
    pt:['Rezar','Gozosos','Luminosos','Dolorosos','Gloriosos']
  };
  const paths = ['', 'M2 12H22 M12 2V22 M5 5L19 19 M5 19L19 5',
    'M6 12a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M12 1V4 M12 20V23 M1 12H4 M20 12H23 M4 4L6 6 M18 18L20 20 M4 20L6 18 M18 6L20 4',
    'M12 2V22 M4 9H20','M12 3L7 11L2 6L4 17H20L22 6L17 11Z M5 20H19'];
  const colors=['','#609fdb','#eac05b','#d8797d','#5aaf90'];
  const layouts = {round:[240,240,12,16,16,18,10,11],amoled:[466,466,31,36,39,44,23,27],
    portrait:[368,448,25,31,25,31,18,21],landscape:[448,368,25,31,25,31,18,21]};
  const cache = new WeakMap();
  window.renderIntentionReader = function(host, data) {
    if (!cache.has(host)) {
      const root=host.attachShadow({mode:'open'});
      root.innerHTML=`<style>
        :host{display:block;position:absolute;inset:0;overflow:hidden;container-type:size;background:#09131f}
        *{box-sizing:border-box}main{position:absolute;transform-origin:top left;font:400 16px Montserrat,sans-serif;letter-spacing:0;text-align:center;color:#f4f7fc;overflow:hidden}
        main>*{position:absolute;left:50%;transform:translateX(-50%);margin:0}
        header{white-space:pre-wrap;overflow-wrap:anywhere;overflow:hidden}
        header.run{white-space:nowrap;overflow-x:auto;scrollbar-width:none}
        .arrow{color:#b8c8db;opacity:.8}svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
        section{display:flex;align-items:center;justify-content:center;white-space:nowrap}
        hr{border:0;background:#554966}
        article{overflow-y:auto;scrollbar-width:none;white-space:pre-wrap;overflow-wrap:anywhere;overscroll-behavior:contain}
        article::-webkit-scrollbar{display:none}aside{background:#c4b1f599;width:2px;pointer-events:none}
        footer{display:grid;place-items:center;color:#09131f;background:#c4b1f5}
      </style><main><svg class="arrow" viewBox="0 0 16 16"><path d="M2 8H11 M2 8L6 4 M2 8L6 12"/><path opacity=".5" d="M11 8H15"/></svg><header></header><section><svg viewBox="0 0 24 24"><path/></svg><span></span></section><hr><article tabindex="0"></article><aside></aside><footer></footer></main>`;
      const q = s=>root.querySelector(s), main=q('main'), body=q('article');
      const scale=()=>{
        const k=Math.min(host.clientWidth/parseFloat(main.style.width),host.clientHeight/parseFloat(main.style.height));
        main.style.transform='scale('+k+')';
      };
      const observer=new ResizeObserver(()=>{if(host.clientWidth) window.renderIntentionReader(host,cache.get(host).data)});
      observer.observe(host);
      cache.set(host,{q,main,body,scale,observer});
      // Request both font subsets before measuring a previously hidden editor.
      document.fonts.load('400 16px Montserrat','ABCąŻ').catch(()=>{}).then(()=>{if(host.isConnected) window.renderIntentionReader(host,cache.get(host).data)});
    }
    const state=cache.get(host); state.data=data;
    const {q,main,body,scale}=state;
    const [w,h,n,nh,b,bh,s,sh]=layouts[data.shape]||layouts.round;
    const u=x=>Math.round(x*Math.min(w,h)/240), round=w===h, cy=u(round?29:21);
    const text=Object.hasOwn(words,data.lang)?words[data.lang]:words.en;
    function put(node,props){for(const [k,v] of Object.entries(props)) node.style[k]=typeof v==='number'?v+'px':v}
    put(main,{width:w,height:h}); scale();
    put(q('.arrow'),{width:u(16),left:u(round?54:16),top:cy-u(8)});
    const title=q('header'), max=w-u(round?128:54);
    title.textContent=(data.title||'—').replace(/[\x00-\x1f]/g,' ');
    title.className='run';
    put(title,{width:max,fontSize:b,lineHeight:bh});
    const short=title.scrollWidth<=max;
    title.className='';
    let lines=1,lh=bh;
    for(const [size,height] of [short?[b,bh]:[n,nh],[s,sh]]){
      lh=height;
      put(title,{top:cy-Math.floor(lh/2),fontSize:size,lineHeight:lh});
      lines=Math.max(1,Math.round(title.offsetHeight/lh));
      if(lines*lh<=u(52))break;
      if(size===s){ title.className='run'; lines=1; }
    }
    title.scrollLeft=0;
    let y=cy+(lines-1)*lh+Math.max(u(20),Math.ceil(lh/2)+Math.floor(nh/2)+u(3));
    const set=Number(data.set), caption=q('section');
    caption.style.display='none';
    if(paths[set]){
      q('section path').setAttribute('d',paths[set]);
      q('span').textContent=text[set]+(['',' I',' II',' III',' IV',' V'][data.part]||'');
      put(caption,{display:'flex',width:'max-content',fontSize:n,lineHeight:nh,color:colors[set],gap:u(6),top:y-nh/2});
      put(q('section svg'),{width:u(14),height:u(14)});
      if(caption.offsetWidth>w-u(round?75:28)) put(caption,{fontSize:s});
      y+=u(15);
    }
    put(q('hr'),{width:u(130),height:u(1),top:y});
    const action=h-u(round?55:48),spacing=u(3), pitch=nh+spacing, available=action-y-u(14);
    const limit=Math.max(1,Math.floor((available+spacing)/pitch)), height=limit*pitch-spacing;
    const top=y+u(8)+Math.floor((available-height)/2), pad=u(round?25:14);
    const key=[data.index,data.desc,data.shape].join('\0');
    if(state.key!==key){body.textContent=(data.desc||'').replace(/\r\n?/g,'\n');body.scrollTop=0;state.key=key}
    put(body,{top:top-Math.floor(spacing/2),width:w-2*pad-u(6),height:height+spacing,fontSize:n,lineHeight:pitch});
    const scroll=()=>{
      const visible=body.clientHeight, total=body.scrollHeight;
      put(q('aside'),{display:total>visible?'block':'none',left:w-pad-1,top:top+height*body.scrollTop/total,height:height*visible/total});
    };
    body.onscroll=scroll;scroll();
    const button=q('footer');
    button.textContent=text[0];
    put(button,{top:action,width:w-2*u(round?40:19),height:u(round?47:38),fontSize:b,borderRadius:u(10),
      clipPath:round?'circle('+u(112)+'px at 50% '+(h/2-action)+'px)':'none'});
    return {lines:Math.round(body.scrollHeight/pitch),overflow:body.scrollHeight>body.clientHeight};
  };
})();

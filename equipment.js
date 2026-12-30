(() => {
  const $ = s => document.querySelector(s);
  const items = JSON.parse($('#catalogue').textContent);
  const photoURL = key => 'img/equipment/' + key + '.webp';
  const categories = ['All','Spectroscopy','Purification','Photoswitching','Electrochemistry','Analytical','Storage','Fabrication','Computation'];
  const icon = name => '<svg aria-hidden="true" class="icon"><use href="#' + name + '"/></svg>';
  const panel = $('#items'), modal = $('dialog');
  let slides = [], current = 0;

  function showSlide(number) {
    current = (number + slides.length) % slides.length;
    const { item, key } = slides[current];
    $('#full').src = photoURL(key);
    $('#full').alt = item.name + (item.model ? ', ' + item.model : '');
    $('#photo-title').textContent = item.name;
    $('.caption .model').textContent = item.model;
    $('.caption .description').textContent = item.description;
    $('#counter').textContent = (current + 1) + ' / ' + slides.length;
    $('#previous').hidden = $('#following').hidden = slides.length === 1;
    modal.scrollTop = 0;
  }
  $('#previous').onclick = () => showSlide(current-1);
  $('#following').onclick = () => showSlide(current+1);
  $('#dismiss').onclick = () => modal.close();
  modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
  modal.addEventListener('keydown', e => {
    if(e.key === 'ArrowLeft' || e.key === 'ArrowRight'){
      e.preventDefault();
      showSlide(current + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  let touch;
  $('#full').addEventListener('touchstart', e => {touch = e.touches.length === 1 ? e.touches[0] : null;},{passive:true});
  $('#full').addEventListener('touchend', e => {
    if (!touch || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - touch.clientX;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - touch.clientY)*1.5)
      showSlide(current + (dx < 0 ? 1 : -1));
    touch = null;
  }, {passive:true});

  // Keep the visitor's selection when switching between All and Photoswitching.
  const hiddenLEDs = new Set();
  let spectrumObserver;
  function ledPanel(item) {
    const block = document.createElement('article');
    block.className = 'instrument detail leds';
    const bands = item.wavelengths.map(w=>({nm:w,centre:w,...item.emission[w]}));
    const colours = [
      ['#9350bd','#cf8def'],['#8442c8','#c390ff'],['#703edf','#b399ff'],
      ['#5d42dd','#a396ff'],['#4b42d9','#978aff'],['#5039ec','#958cff'],
      ['#2a52f4','#7798ff'],['#1075e2','#65adff'],['#008bd4','#4dc2ff'],
      ['#009eaf','#3ddae5'],['#009d7c','#4addb7'],['#22a244','#64d677'],
      ['#e4960c','#ffc551'],['#e14a36','#ff8776']
    ];
    block.innerHTML = `
      <div class="spectrum-head">
        <h2>LED spectral coverage</h2>
        <div class="spectrum-actions">
          <output aria-live="polite"></output>
          <div class="wl-actions">
            <button type="button" data-switch="all">Show all</button>
            <button type="button" data-switch="none">Clear all</button>
          </div>
        </div>
      </div>
      <p class="spectrum-info">Select wavelengths to compare Thorlabs LEDs. Each modelled emission curve is normalised to its own peak.</p>
      <div class="spectrum-frame">
        <svg class="spectrum-plot" role="img" xmlns="http://www.w3.org/2000/svg"></svg>
        <p class="no-selection" hidden>Select a wavelength below to show its spectrum.</p>
      </div>
      <ul aria-label="Toggle LEDs by wavelength in nanometres"></ul>
      <div class="spectrum-legend">
        <div class="spectrum-readout"></div>
      </div>
      <div class="spectrum-foot"></div>
      <details>
        <summary>Models and bandwidths</summary>
        <p>Each curve is a Gaussian centred on the nominal wavelength. Its full width at half maximum (FWHM) gives the width at 50% of peak intensity. These are illustrative profiles. Measured spectra and optical powers can vary.</p>
        <div class="width-table"></div>
        <p>The 310 nm button shows the M310L1 at its nominal wavelength of 308 nm.</p>
      </details>`;
    const find = s=>block.querySelector(s);
    const chart=find('.spectrum-plot'), list=find('ul'), readout=find('.spectrum-readout');
    find('.spectrum-foot').textContent=item.description;
    const table = document.createElement('table');
    table.innerHTML='<thead><tr><th scope="col">LED</th><th scope="col">Thorlabs model</th><th scope="col">FWHM</th></tr></thead><tbody></tbody>';
    const buttons = [];
    let hover=-1, focused=-1, last=-1, geometry;
    const enabled=b=>!hiddenLEDs.has(b.nm);
    function label(b){
      return b.centre+' nm · '+b.model+' · '+b.fwhm+' nm FWHM';
    }
    bands.forEach((b,i)=>{
      const [day,night]=colours[i];
      const li = document.createElement('li');
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='wavelength';
      btn.textContent=b.nm;
      btn.style.setProperty('--day',day);
      btn.style.setProperty('--night',night);
      btn.onclick=()=>toggle(i);
      btn.onpointerenter=e=>{if(e.pointerType==='mouse'){hover=i;highlight();}};
      btn.onpointerleave=()=>{hover=-1;highlight();};
      btn.onfocus=()=>{if(btn.matches(':focus-visible')){focused=i;highlight();}};
      btn.onblur=()=>{focused=-1;highlight();};
      li.append(btn);list.append(li);buttons.push(btn);
      const tr=document.createElement('tr');
      tr.innerHTML='<th scope="row">'+b.centre+' nm</th><td>'+b.model+'</td><td>'+b.fwhm+' nm</td>';
      table.tBodies[0].append(tr);
    });
    find('.width-table').append(table);
    function toggle(i){
      const b=bands[i];
      if(enabled(b))hiddenLEDs.add(b.nm);else hiddenLEDs.delete(b.nm);
      last=i;
      render();
    }
    function reset(show){
      hiddenLEDs.clear();
      if(!show)bands.forEach(b=>hiddenLEDs.add(b.nm));
      last=hover=focused=-1;
      render();
    }
    find('[data-switch="all"]').onclick=()=>reset(true);
    find('[data-switch="none"]').onclick=()=>reset(false);
    function highlight(){
      const active=hover>=0?hover:focused>=0?focused:last;
      const b=bands[active], inspect=hover>=0||focused>=0;
      buttons.forEach((btn,i)=>btn.classList.toggle('is-highlighted',inspect&&active===i));
      chart.querySelectorAll('.trace').forEach(g=>{
        g.style.opacity=inspect&&b&&enabled(b)&&Number(g.dataset.index)!==active?'.23':'1';
      });
      const bracket=chart.querySelector('.width-line');
      if(bracket){
        bracket.replaceChildren();
        if (b&&enabled(b)&&(inspect||hiddenLEDs.size===bands.length-1)){
          const {x,half}=geometry;
          const a=x(b.centre-b.fwhm/2),z=x(b.centre+b.fwhm/2);
          bracket.innerHTML='<path stroke="var(--heading)" stroke-width="1.65" d="M'+a+' '+half+'H'+z+' M'+a+' '+(half-5)+'v10 M'+z+' '+(half-5)+'v10"/>';
        }
      }
      if(b)readout.textContent=label(b)+(enabled(b)?'':' · Hidden');
      else readout.textContent=hiddenLEDs.size===bands.length?'Choose one or more LEDs to compare their emission bands.':'Hover over a peak or focus a wavelength button to see the model and bandwidth.';
    }
    function render(){
      const selected=bands.filter(enabled);
      find('output').textContent=selected.length+' of '+bands.length+' shown';
      find('.no-selection').hidden=selected.length>0;
      const visible=selected.map(b=>b.centre+' nm').join(', ');
      chart.setAttribute('aria-label',selected.length?'Relative emission versus wavelength. Selected LEDs at '+visible:'No LED wavelengths selected.');
      buttons.forEach((btn,i)=>{
        btn.setAttribute('aria-pressed',String(enabled(bands[i])));
        btn.setAttribute('aria-label',(bands[i].centre===bands[i].nm?'':bands[i].nm+' nm button, plotted at ')+label(bands[i]));
      });
      const W=Math.round(chart.getBoundingClientRect().width);
      if(!W)return;
      const small=W<620, medium=W<840, left=small?31:46,right=small?7:16,
        top=small?27:35, base=top+(small?133:171), half=(top+base)/2,H=base+50;
      const x=v=>left+(v-250)*(W-left-right)/415;
      const y=v=>base-(base-top)*v;
      geometry={x,half,W,top,base};
      const f=v=>Number(v.toFixed(2));
      chart.setAttribute('viewBox','0 0 '+W+' '+H);
      chart.style.height=H+'px';
      let axes='',defs='',curves='';
      const line=(x1,y1,x2,y2,extra='')=>`<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="var(--border)" ${extra}/>`;
      const txt=(xx,yy,s,a='middle')=>`<text class="axis-label" text-anchor="${a}" x="${xx}" y="${yy}">${s}</text>`;
      [0,.5,1].forEach(v=>{
        axes+=line(left,y(v),W-right,y(v),v===.5?'stroke-dasharray="4 4"':'');
        axes+=txt(left-(small?5:9),y(v)+4,(v*100)+'%','end');
      });
      const step=W<440?100:50;
      for(let value=250;value<=650;value+=step){
        const xx=f(x(value));
        axes+=line(xx,base,xx,base+5,'stroke-width="1.5"');
        axes+=txt(xx,base+19,value);
      }
      axes+=txt((W+left-right)/2,H-5,'Wavelength (nm)');
      bands.forEach((b,i)=>{
        if(!enabled(b))return;
        const c=f(x(b.centre)),[day,night]=colours[i];
        const tone='style="--day:'+day+';--night:'+night+'"';
        const id='glow'+b.nm;
        curves+='<g class="trace" data-index="'+i+'" '+tone+'>';
          // I(lambda0 ± FWHM/2) = 0.5 for each normalised profile.
          let path='';
          for(let n=-144;n<=144;n++){
            const nm=b.centre+(n/48)*b.fwhm;
            if(nm<250||nm>665)continue;
            const v=Math.exp(-4*Math.LN2*(n/48)**2);
            path+=(path?'L':'M')+f(x(nm))+' '+f(y(v));
          }
          defs+=`<linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1" ${tone}><stop offset="0" stop-color="currentColor" stop-opacity=".36"/><stop offset="1" stop-color="currentColor" stop-opacity=".035"/></linearGradient>`;
          curves+=`<path d="${path}Z" fill="url(#${id})"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="${small?1.75:2.35}" stroke-linejoin="round" />`;
        if(!small)curves+=`<text x="${c}" y="${top-12-(medium&&i%2?13:0)}" text-anchor="middle" fill="var(--heading)" font-weight="570">${b.centre}</text>`;
        curves+='</g>';
      });
      chart.innerHTML='<defs>'+defs+'</defs>'+axes+curves+'<g class="width-line"></g>';
      highlight();
    }
    function hit(event){
      if(!geometry)return -1;
      const box=chart.getBoundingClientRect(),xx=event.clientX-box.left,yy=event.clientY-box.top;
      if(yy>geometry.base+1)return -1;
      let best=-1,dist=Infinity;
      bands.forEach((b,i)=>{
        if(!enabled(b))return;
        const dx=Math.abs(geometry.x(b.centre)-xx);
        const width=geometry.x(b.centre+b.fwhm)-geometry.x(b.centre);
        const offset=(1-Math.exp(-4*Math.LN2*(dx/width)**2))*(geometry.base-geometry.top);
        const proximity=yy<=geometry.top?dx:Math.min(dx,Math.hypot(dx*.33,yy-geometry.top-offset));
        if(proximity<dist&&proximity<16){dist=proximity;best=i;}
      });
      return best;
    }
    chart.onpointermove=e=>{
      if(e.pointerType==='touch')return;
      const idx=hit(e);
      if(idx!==hover){hover=idx;chart.style.cursor=idx<0?'':'pointer';highlight();}
    };
    chart.onpointerleave=()=>{hover=-1;highlight();};
    chart.onclick=e=>{const i=hit(e);if(i>=0){hover=-1;toggle(i);}};
    spectrumObserver=new ResizeObserver(()=>{if(block.isConnected&&geometry?.W!==Math.round(chart.getBoundingClientRect().width))render();});
    spectrumObserver.observe(block);
    render();
    requestAnimationFrame(()=>{if(block.isConnected&&!geometry)render();});
    return block;
  }

  function entry(item, index) {
    if(item.wavelengths) return ledPanel(item);
    const card = document.createElement('article');
    card.className = 'instrument';
    card.innerHTML = '<button type="button" class="photo" aria-haspopup="dialog"><img alt=""><span class="zoom">'+icon('expand')+'</span></button><div class="detail"><h2></h2><p class="model"></p><p class="description"></p></div>';
    if (item.art) {
      card.querySelector('button').replaceWith(document.getElementById(item.art+'-art').content.cloneNode(true));
    } else {
      const button = card.querySelector('button'), image = card.querySelector('img');
      image.loading = 'lazy';
      image.src = photoURL(item.photos[0]);
      image.style.objectPosition = item.position || 'center';
      button.setAttribute('aria-label','Enlarge photograph of ' + item.name + (item.model ? ', ' + item.model : ''));
      if(item.photos.length > 1) button.insertAdjacentHTML('beforeend','<span class="more">'+icon('photos')+item.photos.length+'</span>');
      button.onclick = () => {showSlide(index); modal.showModal();};
    }
    const title = card.querySelector('h2');
    if (item.url) {
      const link = document.createElement('a');
      link.href = item.url;
      link.className = 'resource';
      link.textContent = item.name;
      link.insertAdjacentHTML('beforeend', icon('external'));
      title.append(link);
    } else {
      title.textContent = item.name;
    }
    card.querySelector('.model').textContent = item.model;
    card.querySelector('.description').textContent = item.description;
    return card;
  }
  function select(index, focus=false) {
    tabs.forEach((btn,i) => {
      btn.setAttribute('aria-selected',String(i===index));
      btn.tabIndex = i===index ? 0 : -1;
    });
    if (focus) tabs[index].focus({preventScroll:true});
    panel.setAttribute('aria-labelledby', tabs[index].id);
    spectrumObserver?.disconnect();
    panel.replaceChildren();
    slides = [];
    const shown = items.filter(item => index===0 || item.categories.includes(categories[index]));
    if(categories[index] === 'Photoswitching') {
      const rank = item => item.wavelengths ? 0 : item.photos.includes('qpod-power-drivers') ? 1 : item.photos.includes('qpod-lowt') ? 2 : 3;
      shown.sort((a,b) => rank(a)-rank(b));
    }
    shown.forEach(item => {
      panel.append(entry(item,slides.length));
      item.photos.forEach(key => slides.push({key,item}));
    });
  }
  const tabs = categories.map((name, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role','tab');
    btn.id = 'tab-' + name.toLowerCase();
    btn.setAttribute('aria-controls','items');
    btn.innerHTML = icon(name==='Photoswitching' ? 'sun' : name.toLowerCase()) + name;
    function activate(i,focus) {
      select(i,focus);
      try { history.replaceState(null,'','#'+categories[i].toLowerCase()); } catch {}
    }
    btn.onclick = () => activate(index,false);
    btn.onkeydown = e => {
      const n = categories.length;
      const next = {ArrowRight:(index+1)%n,ArrowLeft:(index+n-1)%n,Home:0,End:n-1}[e.key];
      if(next !== undefined){e.preventDefault();activate(next,true);}
    };
    $('.tabs').append(btn);
    return btn;
  });
  const school = $('#school');
  const services = Array.from(school.querySelectorAll('[role=tab]'));
  const nameFor = tab => tab.id.slice('facility-'.length);
  function pickService(active, focus=false) {
    for(const tab of services){
      const selected = tab===active;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    }
    if(focus) active.focus({preventScroll:true});
  }
  function openService(tab, jump=false){
    pickService(tab,true);
    const hash = '#school-'+nameFor(tab);
    if(location.hash !== hash){
      try { history[jump?'pushState':'replaceState'](null,'',hash); } catch {}
    }
    if(jump) school.scrollIntoView({block:'start'});
  }
  services.forEach((tab,i) => {
    tab.onclick=()=>openService(tab);
    tab.onkeydown=e=>{
      const n=services.length;
      const next={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
      if(next!==undefined){e.preventDefault();openService(services[next]);}
    };
    const shortcut = document.querySelector('.school-links a[href="#school-'+nameFor(tab)+'"]');
    shortcut.addEventListener('click',e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0) return;
      e.preventDefault();
      openService(tab,true);
    });
  });
  $('.return').onclick = e => {
    if (e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0) return;
    e.preventDefault();
    const active = tabs.find(t=>t.getAttribute('aria-selected')==='true') || tabs[0];
    try {history.replaceState(null,'','#'+active.id.slice(4));} catch {}
    active.focus({preventScroll:true});
    $('#group-equipment').scrollIntoView({block:'start'});
  };
  function fromHash(){
    const hash = location.hash.slice(1).toLowerCase();
    const service = services.find(t=>'school-'+nameFor(t)===hash);
    const index=categories.findIndex(c=>c.toLowerCase()===hash);
    if(index>=0 || !panel.hasChildNodes()) select(Math.max(index,0));
    if(service){
      pickService(service);
      requestAnimationFrame(()=>school.scrollIntoView({block:'start',behavior:'instant'}));
    }
  }
  window.addEventListener('hashchange',fromHash);
  fromHash();
})();

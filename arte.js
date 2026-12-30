'use strict';
/* banner de oferta e catálogo: desenhados no próprio celular, sem bibliotecas */
const AZUL='#0057E0',ESCURO='#0B1F44',AMARELO='#FFD21F';
async function carregarFoto(p){
  try{const r=await fetch(foto(p),{mode:'cors'});if(!r.ok)return null;return await createImageBitmap(await r.blob())}catch(e){return null}
}
function tela2d(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.textAlign='center';x.textBaseline='alphabetic';return[c,x]}
const fonte=(x,t,peso=800)=>x.font=peso+' '+t+'px system-ui,Roboto,Arial,sans-serif';
/* quebra o texto em linhas que cabem na largura */
function linhas(x,t,larg,max){
  const r=[];let l='';
  for(const p of String(t||'').split(/\s+/).filter(Boolean)){
    const n=l?l+' '+p:p;
    if(x.measureText(n).width<=larg||!l)l=n;else{r.push(l);l=p}
  }
  if(l)r.push(l);
  if(r.length>max){r.length=max;r[max-1]+='…'}
  return r.map(s=>{while(s.length>2&&x.measureText(s).width>larg)s=s.slice(0,-2)+'…';return s});
}
function ajustar(x,t,larg,tam,peso){fonte(x,tam,peso);while(tam>18&&x.measureText(t).width>larg)fonte(x,tam-=2,peso);return tam}
function encaixar(x,im,px,py,w,h){
  x.fillStyle='#EEF4FF';x.fillRect(px,py,w,h);
  if(!im){x.fillStyle=AZUL;fonte(x,Math.min(w,h)/4);x.fillText('🛍️',px+w/2,py+h/2+Math.min(w,h)/12);return}
  const r=Math.min(w/im.width,h/im.height),nw=im.width*r,nh=im.height*r;
  x.drawImage(im,px+(w-nw)/2,py+(h-nh)/2,nw,nh);
}
function riscado(x,t,cx,y,tam){
  ajustar(x,t,900,tam,600);x.fillStyle='#6B7280';x.fillText(t,cx,y);
  const w=x.measureText(t).width;x.fillRect(cx-w/2-6,y-tam*.32,w+12,Math.max(3,tam/12));
}
const paraBlob=(c,q=.9)=>new Promise((ok,erro)=>c.toBlob(b=>b?ok(b):erro(new Error('Não consegui criar a imagem.')),'image/jpeg',q));

async function fazerBanner(a,loja,fone){
  const [c,x]=tela2d(1080,1350),of=emOferta(a),agora=precoAtual(a);
  x.fillStyle=AZUL;x.fillRect(0,0,1080,190);
  x.fillStyle='#fff';fonte(x,92,900);x.fillText('Tá na Praça',540,128);
  x.fillStyle=AMARELO;x.fillRect(0,190,1080,100);
  x.fillStyle=ESCURO;fonte(x,56,900);x.fillText(of?'🔥 OFERTA DO DIA':'ANUNCIADO NA PRAÇA',540,260);
  encaixar(x,a.fotos[0]?await carregarFoto(a.fotos[0]):null,40,320,1000,590);
  x.fillStyle=ESCURO;fonte(x,58,800);
  linhas(x,a.titulo,1000,2).forEach((l,i)=>x.fillText(l,540,985+i*66));
  if(agora!==a.preco&&a.preco)riscado(x,'De '+a.preco,540,1110,46);
  if(agora){x.fillStyle=AZUL;ajustar(x,agora,1000,110,900);x.fillText(agora,540,1215)}
  x.fillStyle=ESCURO;x.fillRect(0,1245,1080,105);
  x.fillStyle='#fff';const rodape=[loja,fone].filter(Boolean).join(' · ');ajustar(x,rodape,1020,44,700);x.fillText(rodape,540,1312);
  return paraBlob(c);
}

/* PDF simples: cada página é uma imagem JPEG em tamanho A4 */
async function montarPdf(paginas){
  const enc=new TextEncoder(),partes=[],pos=[];let tam=0;
  const por=p=>{const b=typeof p==='string'?enc.encode(p):p;partes.push(b);tam+=b.length};
  const obj=(n,corpo,dados)=>{pos[n]=tam;por(n+' 0 obj\n'+corpo+'\n');if(dados){por('stream\n');por(dados);por('\nendstream\n')}por('endobj\n')};
  por('%PDF-1.4\n');
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Count '+paginas.length+' /Kids ['+paginas.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  for(let i=0;i<paginas.length;i++){
    const n=3+i*3,c=paginas[i],jpg=new Uint8Array(await(await paraBlob(c,.85)).arrayBuffer()),cmd='q 595 0 0 842 0 0 cm /F Do Q';
    obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /F '+(n+2)+' 0 R >> >> /Contents '+(n+1)+' 0 R >>');
    obj(n+1,'<< /Length '+cmd.length+' >>',cmd);
    obj(n+2,'<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>',jpg);
  }
  const total=3+paginas.length*3,xref=tam;
  por('xref\n0 '+total+'\n0000000000 65535 f \n'+pos.slice(1).map(p=>String(p).padStart(10,'0')+' 00000 n \n').join(''));
  por('trailer\n<< /Size '+total+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
  return new Blob(partes,{type:'application/pdf'});
}
async function fazerCatalogo(anuncios,loja){
  const paginas=[],total=Math.ceil(anuncios.length/6);
  for(let p=0;p<total;p++){
    const [c,x]=tela2d(1240,1754);
    x.fillStyle=AZUL;x.fillRect(0,0,1240,200);
    x.fillStyle='#fff';ajustar(x,loja.nome,1160,66,900);x.fillText(loja.nome,620,95);
    fonte(x,34,600);x.fillText('Catálogo · Tá na Praça · '+new Date().toLocaleDateString('pt-BR'),620,160);
    const itens=anuncios.slice(p*6,p*6+6),fotos=await Promise.all(itens.map(a=>a.fotos[0]?carregarFoto(a.fotos[0]):null));
    itens.forEach((a,i)=>{
      const px=40+(i%2)*600,py=230+Math.floor(i/2)*480,meio=px+280,agora=precoAtual(a);
      x.strokeStyle='#D6E0F5';x.lineWidth=3;x.strokeRect(px,py,560,460);
      encaixar(x,fotos[i],px+10,py+10,540,270);
      x.fillStyle=ESCURO;fonte(x,32,700);
      linhas(x,a.titulo,520,2).forEach((l,j)=>x.fillText(l,meio,py+325+j*38));
      if(agora!==a.preco&&a.preco)riscado(x,a.preco,meio,py+400,28);
      x.fillStyle=AZUL;const t=agora||'Preço a combinar';ajustar(x,t,520,40,900);x.fillText(t,meio,py+444);
    });
    x.fillStyle=ESCURO;x.fillRect(0,1674,1240,80);
    x.fillStyle='#fff';const r='Pedidos no WhatsApp: '+loja.whatsapp+' · '+loja.cidade+' · página '+(p+1)+' de '+total;ajustar(x,r,1180,32,700);x.fillText(r,620,1725);
    paginas.push(c);
  }
  return montarPdf(paginas);
}

/* a imagem não tem botão: a legenda leva o link direto para o WhatsApp do vendedor */
function legendaBanner(a){
  const f=a.vendedores?.whatsapp,preco=precoAtual(a);
  return [a.titulo+(preco?' - '+preco:''),
    f?'👉 Chamar o vendedor: https://wa.me/'+zap(f)+'?text='+encodeURIComponent('Oi! Vi no Tá na Praça: '+a.titulo):'',
    'Veja no Tá na Praça: '+location.origin+location.pathname.replace('painel.html','')+'#/anuncio/'+a.id].filter(Boolean).join('\n');
}

/* mostra o arquivo pronto com os botões de baixar e compartilhar */
let pronto=null;
const noApp=()=>!!window.Praca,appAntigo=()=>PAINEL&&!noApp()&&/; wv\)/.test(navigator.userAgent);
function fecharArte(){$('#arte')?.remove();if(pronto?.url)URL.revokeObjectURL(pronto.url);pronto=null}
/* com foto: manda a foto com o texto na legenda; sem foto: só o texto com o link */
const linkZap=t=>'https://wa.me/?text='+encodeURIComponent(t);
const botaoEnviar=(a,texto,classe,rotulo,div)=>a.fotos?.length
  ?`<button class="${classe}" data-a="enviarfoto" data-foto="${esc(a.fotos[0])}" data-texto="${esc(texto)}"${div?` data-div="${div}"`:''}>${rotulo}</button>`
  :`<a class="${classe}" target="_blank" rel="noopener" href="${esc(linkZap(texto))}">${rotulo}</a>`;
function mostrarArte(blob,nome,texto,div){
  fecharArte();
  const arq=new File([blob],nome,{type:blob.type}),url=URL.createObjectURL(blob);
  pronto={blob,arq,url,nome,texto,div};
  const pode=noApp()||!!navigator.canShare?.({files:[arq]}),img=blob.type.startsWith('image/');
  const botoes=appAntigo()?'<p>Para baixar, instale a versão nova do app do painel (ou abra o painel pelo Chrome).</p>':`${pode?'<button class="btn wa" data-a="artemandar">Compartilhar / mandar no WhatsApp</button>':''}<button class="btn" data-a="artebaixar">⬇️ Baixar no celular</button>`;
  /* app antigo ou navegador que não manda arquivo: sobra o envio só do texto */
  const soTexto=texto&&(!pode||(noApp()&&!window.Praca.mandar))?`<a class="btn line" target="_blank" rel="noopener" href="${esc(linkZap(texto))}">Mandar só o texto com o link</a>`:'';
  document.body.insertAdjacentHTML('beforeend',`<div id="arte" role="dialog" aria-label="Arquivo pronto"><div class="box">${img?`<img src="${url}" alt="Imagem pronta">`:`<h3>📄 Catálogo pronto</h3><p>${esc(nome)}</p>`}${botoes}${soTexto}<button class="btn line" data-a="artefechar">Fechar</button></div></div>`);
}
const base64=b=>new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(b)});
async function peloApp(compartilhar){
  const dados=await base64(pronto.blob);
  const erro=compartilhar&&pronto.texto&&window.Praca.mandar?window.Praca.mandar(dados,pronto.nome,pronto.blob.type,pronto.texto):window.Praca.salvar(dados,pronto.nome,pronto.blob.type,compartilhar);
  if(erro)toast(erro);else if(!compartilhar)toast('Salvo na pasta Downloads do celular.');
}
const nomeArq=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'arquivo';
Object.assign(acoes,{
 artefechar:fecharArte,
 async artebaixar(){
  if(noApp())return peloApp(false);
  const l=document.createElement('a');l.href=pronto.url;l.download=pronto.nome;document.body.appendChild(l);l.click();l.remove();toast('Baixando…');
 },
 async artemandar(){
  const div=pronto.div;
  if(noApp())await peloApp(true);
  else try{await navigator.share(pronto.texto?{files:[pronto.arq],text:pronto.texto}:{files:[pronto.arq]})}catch(e){if(e.name!=='AbortError')toast('Não deu para compartilhar. Use Baixar.');return}
  /* divulgação de um pedido: já pergunta em quais grupos foi postado */
  if(div){fecharArte();perguntarGrupos(div)}
 },
 async enviarfoto(el){
  toast('Preparando a foto…');
  const r=await fetch(foto(el.dataset.foto));
  if(!r.ok)throw new Error('a foto não carregou');
  mostrarArte(await r.blob(),'anuncio.jpg',el.dataset.texto,el.dataset.div);
 },
 async banner(el){
  toast('Montando o banner…');
  const a=(await db('anuncios?select=*,vendedores(nome,whatsapp)&id=eq.'+el.dataset.id))[0];
  if(!a)return toast('Anúncio não encontrado.');
  mostrarArte(await fazerBanner(a,a.vendedores?.nome,a.vendedores?.whatsapp),'oferta-'+nomeArq(a.titulo)+'.jpg',legendaBanner(a),el.dataset.div);
 },
 async catalogo(){
  const l=(telas.meus||[]).filter(a=>a.tipo==='ofereco'&&dias(a)>0&&!a.vendido&&!falta(a)).slice(0,60);
  if(!l.length)return toast('Você ainda não tem produto no ar para pôr no catálogo.');
  toast('Montando o catálogo…');
  mostrarArte(await fazerCatalogo(l,eu),'catalogo-'+nomeArq(eu.nome)+'.pdf');
 }
});
addEventListener('hashchange',fecharArte);

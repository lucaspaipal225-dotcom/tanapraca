'use strict';
const URL_BASE='https://jrlwybqejalhdlbolohu.supabase.co';
const CHAVE='sb_publishable_YRJI9mvZoYMcR3nUSl6Oew_OQcRYo3k'; // chave pública; quem protege os dados são as regras do banco
const CATS={veiculos:['Veículos','🚗'],imoveis:['Imóveis','🏠'],agro:['Agro e animais','🐄'],produtos:['Produtos','🛒'],servicos:['Serviços','🛠️']};
const TIPOS_AVISO=['Posto de saúde','Coleta de lixo','Comunidade','Evento'];
const SITUACOES={pendente:'Aguardando a equipe',postado:'Postado',recusado:'Não deu para postar'};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const digitos=s=>String(s||'').replace(/\D/g,'');
const zap=f=>{const d=digitos(f);return d.length<=11?'55'+d:d};
const PAINEL=document.body.dataset.painel==='1';
/* o painel tem login próprio: entrar na loja não abre o painel */
const CHAVE_SESSAO=PAINEL?'tnp.painel':'tnp.sessao';
const ler=()=>{try{return JSON.parse(localStorage.getItem(CHAVE_SESSAO))}catch(e){return null}};
let sessao=ler(), eu=null, equipe=false, papel='', aba='inicio', filtro={q:'',cat:'',tipo:'ofereco'}, aj={}, porVendedor=null;
/* coisas do comprador ficam só no aparelho dele */
const pega=(k,d)=>{try{const v=JSON.parse(localStorage.getItem('tnp.'+k));return v??d}catch(e){return d}};
const poe=(k,v)=>{try{localStorage.setItem('tnp.'+k,JSON.stringify(v))}catch(e){}};
const uid=()=>{const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)};
const fixo=k=>{let v=pega(k);if(!v){v=uid();poe(k,v)}return v};
const hoje=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Porto_Velho'});
const emOferta=a=>a.oferta_dia===hoje();
const falta=a=>a.vendido||a.em_falta||a.estoque===0;
const rotuloFalta=a=>a.vendido?'Vendido':'Em falta';
function contar(anuncio,tipo){
  let c=pega('contou',{});if(c.dia!==hoje())c={dia:hoje(),l:[]};
  const k=tipo+anuncio;if(c.l.includes(k))return;c.l.push(k);poe('contou',c);
  rpc('contar',{p_anuncio:anuncio,p_tipo:tipo}).catch(()=>{});
}
const avisar=body=>chamar('/functions/v1/avisar',{method:'POST',body});
const rpc=(f,body={})=>db('rpc/'+f,{method:'POST',body});

function guardar(s){sessao=s;try{s?localStorage.setItem(CHAVE_SESSAO,JSON.stringify(s)):localStorage.removeItem(CHAVE_SESSAO)}catch(e){}}
function toast(t){const d=$('#toast');d.textContent=t;d.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>d.style.display='none',4000)}

async function chamar(caminho,op={}){
  const h={apikey:CHAVE,...op.headers};
  if(sessao)h.Authorization='Bearer '+sessao.access_token;
  let corpo=op.body;
  if(corpo&&!(corpo instanceof Blob)){corpo=JSON.stringify(corpo);h['Content-Type']='application/json'}
  const r=await fetch(URL_BASE+caminho,{method:op.method||'GET',headers:h,body:corpo});
  const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null}catch(e){}
  if(!r.ok){const e=new Error((j&&(j.msg||j.message||j.error_description))||'Erro '+r.status);e.status=r.status;throw e}
  return j;
}
const db=(c,op)=>chamar('/rest/v1/'+c,op);
const foto=p=>URL_BASE+'/storage/v1/object/public/fotos/'+p.split('/').map(encodeURIComponent).join('/');

function novaSessao(j){guardar({access_token:j.access_token,refresh_token:j.refresh_token,id:j.user.id,expira:Date.now()+(j.expires_in-60)*1000})}
async function renovarSessao(){
  if(!sessao||Date.now()<sessao.expira)return;
  const velha=sessao;sessao=null;
  try{novaSessao(await chamar('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:velha.refresh_token}}))}
  catch(e){if(e.status>=400&&e.status<500)guardar(null);else{sessao=velha;throw e}}
}
async function carregarEu(){
  eu=null;equipe=false;papel='';
  aj=(await db('ajustes?select=*'))[0]||{};
  if(!sessao)return;
  const [v,q]=await Promise.all([db('vendedores?select=*&id=eq.'+sessao.id),db('equipe?select=papel&user_id=eq.'+sessao.id)]);
  eu=v[0]||null;equipe=q.length>0;papel=q[0]?.papel||'';
}

/* anúncio fica no ar 30 dias (ofereço) ou 15 (procuro), contados da última renovação */
const dias=a=>Math.ceil((new Date(a.renovado_em).getTime()+(a.tipo==='procuro'?15:30)*864e5-Date.now())/864e5);
const quando=d=>new Date(d).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const capa=a=>a.fotos.length?`<img src="${esc(foto(a.fotos[0]))}" alt="" loading="lazy">`:(CATS[a.categoria]||['','📦'])[1];
const precoAtual=a=>emOferta(a)&&a.preco_oferta?a.preco_oferta:a.preco;
/* na oferta: preço normal riscado em cima, preço de hoje embaixo */
const reais=p=>/^\s*\d/.test(p||'')?'R$ '+p:p||'';
const precoHtml=a=>precoAtual(a)!==a.preco?`<s>${esc(reais(a.preco))}</s><br>${esc(reais(precoAtual(a)))}`:esc(reais(a.preco));
const cartao=a=>`<a class="card" href="#/anuncio/${a.id}"><div class="foto">${capa(a)}</div><div class="tx">${a.tipo==='procuro'?'<span class="tag">Procuro</span>':''}${falta(a)?`<span class="tag red">${rotuloFalta(a)}</span>`:''}${emOferta(a)?'<span class="tag">🔥 Hoje</span>':''}<b>${esc(a.titulo)}</b><div class="preco">${precoHtml(a)}</div><div class="meta">📍 ${esc(a.local)}</div></div></a>`;
const grade=l=>l.length?'<div class="grid">'+l.map(cartao).join('')+'</div>':'<div class="vazio">Nenhum anúncio aqui ainda.</div>';
const avisoBox=(a,adm)=>`<div class="box"><span class="tag">${esc(a.tipo)}</span>${a.cancelado?'<span class="tag red">Cancelado</span>':''}${a.foto?`<img class="fa" src="${esc(foto(a.foto))}" alt="" loading="lazy">`:''}<h3>${esc(a.titulo)}</h3><p><b>${quando(a.quando)}</b><br>${esc(a.detalhes)}</p>${adm?`<button class="btn line" data-a="cancelar" data-id="${a.id}" data-v="${!a.cancelado}">${a.cancelado?'Reativar':'Cancelar aviso'}</button>`:`<a class="btn line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent((a.cancelado?'CANCELADO: ':'')+a.titulo+'\n'+quando(a.quando)+'\n'+a.detalhes+'\nAviso do Tá na Praça')}">Mandar no WhatsApp</a>`}</div>`;
const listarAvisos=()=>db('avisos?select=*&order=quando.asc&quando=gte.'+new Date(Date.now()-864e5/4).toISOString());
const listarAnuncios=async f=>(await db('anuncios?select=*&order=renovado_em.desc&limit=200'+(f||''))).filter(a=>dias(a)>0&&!a.vendido);
const barra=(t,volta='#/')=>`<div class="bar"><a href="${volta}" aria-label="Voltar">‹</a><h1>${t}</h1></div>`;
const campo=(id,r,extra='',v='')=>`<label for="${id}">${r}</label><input class="in" id="${id}" value="${esc(v)}" ${extra}>`;


const itemTxt=i=>i.q+'x '+i.titulo+(i.tam?' · '+i.tam:'')+(i.cor?' · '+i.cor:'');
const ST={novo:'Aguardando o vendedor',aceito:'Aceito',saiu:'Saiu para entrega',recebido:'Recebido',recusado:'Recusado'};
const pedidoBox=(p,titulo,botoes)=>`<div class="box"><span class="tag${p.situacao==='recusado'?' red':''}">${ST[p.situacao]}</span><h3>${esc(titulo)}</h3><p>${p.itens.map(i=>esc(itemTxt(i))).join('<br>')}<br><b>Total: ${esc(p.total)}</b><br>${esc(p.modo)}${p.endereco?': '+esc(p.endereco):''}</p><div class="meta">${quando(p.criado_em)}</div>${botoes}</div>`;
function reputacao(r){
  const t=r.sim+r.nao;
  if(t<5)return `<div class="meta">Vendedor novo · ${t} avaliação(ões)</div>`;
  const p=r.sim/t,n=p>=.8?3:p>=.5?2:1,cor=['#D93025','#F2B200','#1FA855'][n-1];
  return `<div class="rep">${[1,2,3].map(i=>`<i${i<=n?` style="background:${cor}"`:''}></i>`).join('')}</div><div class="meta">${['Muitas reclamações','Reputação regular','⭐ Bom vendedor'][n-1]} · 👍 ${r.sim} · 👎 ${r.nao}</div>`;
}
const botaoSeguir=v=>`<button class="btn line" data-a="seguir" data-id="${v}">${pega('segue',[]).includes(v)?'Seguindo ✓':'+ Seguir loja'}</button>`;
function avaliarBox(v){
  if(pega('avaliou',[]).includes(v))return '<p class="meta">Você já avaliou este vendedor. Obrigado!</p>';
  if(!pega('tocou',[]).includes(v))return '<p class="meta">Para avaliar, primeiro chame o vendedor ou faça um pedido.</p>';
  return `<div class="box"><b>Como foi com este vendedor?</b><label for="motivo">Se não gostou, qual o motivo?</label><select class="in" id="motivo"><option>Atendimento</option><option>Entrega</option><option>Produto</option><option>Outro</option></select>${campo('coment','Comentário (só o vendedor e a equipe veem)','maxlength="300"')}<div class="row"><button class="btn line" data-a="avaliar" data-id="${v}" data-v="true">👍 Gostei</button><button class="btn line" data-a="avaliar" data-id="${v}" data-v="false">👎 Não gostei</button></div></div>`;
}
const marca=(k,v)=>{const l=pega(k,[]);if(!l.includes(v))poe(k,[...l,v])};
const alterna=(k,v)=>{const l=pega(k,[]),tem=l.includes(v);poe(k,tem?l.filter(x=>x!==v):[...l,v]);return !tem};

const telas={
 async inicio(){
  const [an,av]=await Promise.all([listarAnuncios(),listarAvisos()]);
  telas.lista=an;
  const vistos=new Set(),of=an.filter(a=>emOferta(a)&&!falta(a)&&!vistos.has(a.vendedor_id)&&vistos.add(a.vendedor_id));
  if(of.length){const r=new Date().getHours()%of.length;of.push(...of.splice(0,r))}
  const segue=pega('segue',[]),nov=an.filter(a=>segue.includes(a.vendedor_id)).slice(0,6),cart=pega('cart',[]);
  const faixa=(t,l)=>l.length?`<h2>${t}</h2><div class="faixa">${l.map(cartao).join('')}</div>`:'';
  return {html:`<div class="hero"><h1>Tá na Praça</h1><p>Compre • Venda • Fique sabendo</p><p>📍 Nova Mamoré e região</p><button class="sino" data-a="avisos">${pega('avisos')?'🔕 Desativar avisos':'🔔 Ativar avisos'}</button></div><div class="pad">
  <input class="busca" id="q" type="search" aria-label="Buscar" placeholder="O que você está procurando?" value="${esc(filtro.q)}">
  <div class="pills">${[['','Todos'],...Object.entries(CATS).map(([k,v])=>[k,v[1]+' '+v[0]])].map(([k,n])=>`<button class="pill${filtro.cat===k?' on':''}" data-a="cat" data-id="${k}">${n}</button>`).join('')}</div>
  ${cart.length?`<a class="btn" href="#/carrinho">🛒 Ver carrinho (${cart.length})</a>`:''}${pega('pedidos',[]).length?'<a class="btn line" href="#/pedidos">📦 Meus pedidos</a>':''}
  ${faixa('🔥 Oferta do dia',of)}${faixa('Novidades de quem você segue',nov)}
  <h2>Avisos da cidade</h2>${av.length?'<div class="avisos">'+av.map(a=>avisoBox(a)).join('')+'</div>':'<div class="meta">Nenhum aviso no momento.</div>'}
  <h2>Anúncios</h2><div class="pills">${[['ofereco','Ofereço'],['procuro','Procuro']].map(([k,n])=>`<button class="pill${filtro.tipo===k?' on':''}" data-a="tipoaba" data-id="${k}">${n}</button>`).join('')}</div><div id="res"></div>
  ${aj.canal?`<a class="btn wa" target="_blank" rel="noopener" href="${esc(aj.canal)}">Seguir o canal no WhatsApp</a>`:''}<a class="btn line" href="#/ajuda">💬 Ajuda: falar com a equipe</a>
  <p class="meta">Veja o produto antes de pagar. A venda é direta com o vendedor. <a href="#/termos">Termos e privacidade</a></p></div>`,depois:filtrar};
 },
 async anuncio(id){
  const a=(await db('anuncios?select=*,vendedores(nome,whatsapp)&id=eq.'+encodeURIComponent(id)))[0];
  if(!a||(dias(a)<=0&&a.vendedor_id!==sessao?.id))return barra('Anúncio')+'<div class="vazio">Este anúncio não está mais no ar.</div>';
  telas.atual=a;
  const meu=sessao&&a.vendedor_id===sessao.id,vid=a.vendedor_id;
  if(!meu)contar(a.id,'visita');
  const [rep,perg]=await Promise.all([rpc('reputacao',{p_vendedor:vid}),db('perguntas?select=*&order=criado_em.asc&anuncio_id=eq.'+a.id)]);
  const v=a.vendedores||{nome:'Vendedor',whatsapp:''};
  const msg=(a.tipo==='procuro'?'Oi! Vi seu pedido no Tá na Praça e tenho isso: ':'Oi! Vi seu anúncio no Tá na Praça: ')+a.titulo;
  const compra=a.tipo==='ofereco'&&a.categoria==='produtos'&&!falta(a)&&!meu;
  const sel=(k,t,l)=>l.length?`<label for="${k}">${t}</label><select class="in" id="${k}">${l.map(o=>`<option value="${esc(o)}"${a.falta.includes(o)?' disabled':''}>${esc(o)}${a.falta.includes(o)?' (em falta)':''}</option>`).join('')}</select>`:'';
  const fav=pega('favs',[]).includes(a.id);
  const entrega=a.tipo==='ofereco'?`<div class="box"><b>Entrega</b>${a.entrega_onde==='Só retirada'?'<p>Só retirada no local</p>':`<p>Prazo: ${esc(a.prazo)}<br>Onde entrega: ${esc(a.entrega_onde)}</p>`}${a.entrega_obs?`<div class="meta">${esc(a.entrega_obs)}</div>`:''}</div>`:'';
  return barra('Anúncio')+(a.fotos.length?'<div class="gal">'+a.fotos.map(f=>`<img src="${esc(foto(f))}" alt="Foto do anúncio">`).join('')+'</div>':'')+`<div class="pad">
  <span class="tag">${a.tipo==='procuro'?'Procuro':'Ofereço'}</span><span class="tag">${esc(CATS[a.categoria][0])}</span>${falta(a)?`<span class="tag red">${rotuloFalta(a)}</span>`:''}${emOferta(a)?'<span class="tag">🔥 Oferta de hoje</span>':''}
  <h2>${esc(a.titulo)}</h2><div class="preco">${precoHtml(a)}</div><div class="meta">📍 ${esc(a.local)}${a.estoque>0?' · '+a.estoque+' disponível(is)':''}</div>
  <div class="box" style="margin-top:12px"><p style="white-space:pre-line">${esc(a.descricao)}</p></div>
  ${compra?`<div class="box"><h3>Comprar</h3>${sel('tam','Tamanho',a.tamanhos)}${sel('cor','Cor',a.cores)}${campo('qtd','Quantidade','type="number" min="1" inputmode="numeric"','1')}<button class="btn" data-a="comprar" data-v="ja">Fazer pedido</button><button class="btn line" data-a="comprar">Adicionar ao carrinho</button></div>`:''}
  ${falta(a)?'':`<a class="btn wa" data-a="zap" target="_blank" rel="noopener" href="https://wa.me/${zap(v.whatsapp)}?text=${encodeURIComponent(msg)}">${compra?'Tirar dúvida no WhatsApp':'Chamar no WhatsApp'}</a>`}
  <div class="row"><button class="btn line" data-a="favoritar" data-id="${a.id}">${fav?'❤️ Favorito':'🤍 Favoritar'}</button>${botaoEnviar(a,a.titulo+' - '+precoAtual(a)+'\n'+location.href,'btn line','Compartilhar')}</div>
  <div class="box" style="margin-top:12px"><b>${esc(v.nome)}</b>${reputacao(rep)}<a class="btn line" href="#/loja/${vid}">Ver a loja</a>${meu?'':botaoSeguir(vid)}</div>
  ${entrega}
  <h2>Perguntas ao vendedor</h2>${perg.map(p=>`<div class="box"><b>${esc(p.pergunta)}</b><div class="meta">${p.resposta?'Resposta: '+esc(p.resposta):'Aguardando resposta'}</div>${meu?campo('r-'+p.id,'Sua resposta','maxlength="200"',p.resposta)+`<button class="btn line" data-a="responder" data-id="${p.id}">Responder</button><button class="btn red" data-a="tirarpergunta" data-id="${p.id}">Apagar pergunta</button>`:''}</div>`).join('')||'<p class="meta">Nenhuma pergunta ainda.</p>'}
  ${meu?'':`${campo('perg','Sua pergunta','maxlength="150"')}<button class="btn line" data-a="perguntar">Perguntar</button><p class="meta">Todos veem. Não escreva telefone nem dados pessoais.</p>${avaliarBox(vid)}<a class="btn red" href="#/denunciar/${a.id}">Denunciar</a>`}</div>`;
 },
 async loja(id){
  const [v,an]=await Promise.all([db('vendedores?select=*&id=eq.'+encodeURIComponent(id)),listarAnuncios('&vendedor_id=eq.'+encodeURIComponent(id))]);
  if(!v[0])return barra('Loja')+'<div class="vazio">Loja não encontrada.</div>';
  const rep=await rpc('reputacao',{p_vendedor:v[0].id});
  const catalogo='Catálogo de '+v[0].nome+':\n'+an.filter(a=>!falta(a)).slice(0,30).map(a=>'• '+a.titulo+' - '+precoAtual(a)).join('\n')+'\n'+location.href;
  return barra(esc(v[0].nome))+`<div class="pad"><p class="meta">📍 ${esc(v[0].cidade)}</p><div class="box">${reputacao(rep)}${sessao?.id===v[0].id?'':botaoSeguir(v[0].id)+avaliarBox(v[0].id)}</div>${grade(an)}<a class="btn line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(catalogo)}">Mandar o catálogo no WhatsApp</a><a class="btn line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Veja a loja '+v[0].nome+' no Tá na Praça: '+location.href)}">Compartilhar a loja</a></div>`;
 },
 async favoritos(){
  const ids=pega('favs',[]),l=(await listarAnuncios()).filter(a=>ids.includes(a.id));
  return barra('Favoritos')+`<div class="pad">${l.length?grade(l):'<div class="vazio">Toque em Favoritar num anúncio para guardar aqui.</div>'}</div>`;
 },
 async carrinho(){
  const c=pega('cart',[]);
  if(!c.length)return barra('Carrinho')+'<div class="vazio">Seu carrinho está vazio.</div>';
  return barra('Carrinho')+`<div class="pad"><div class="box"><h3>${esc(c[0].loja)}</h3>${c.map((i,n)=>`<p>${esc(itemTxt(i))} · ${esc(i.preco)} <button class="link" data-a="tiraritem" data-id="${n}">Tirar</button></p>`).join('')}</div>${campo('nome','Seu nome','maxlength="40"',pega('nome',''))}${campo('fone','Seu WhatsApp com DDD','type="tel"',pega('fone',''))}<label for="modo">Como receber</label><select class="in" id="modo"><option>Entrega</option><option>Retirada</option></select>${campo('end','Endereço ou ramal (para entrega)','maxlength="100"')}<p class="meta">Pague direto ao vendedor. O Tá na Praça não recebe pagamento.</p><button class="btn" data-a="pedido">Fazer pedido</button></div>`;
 },
 async pedidos(){
  const cod=pega('pedidos',[]),l=cod.length?await rpc('meus_pedidos',{p_codigos:cod}):[];
  return barra('Meus pedidos')+`<div class="pad">${l.map(p=>pedidoBox(p,p.loja,['aceito','saiu'].includes(p.situacao)?`<button class="btn" data-a="recebi" data-id="${p.codigo}">Recebi</button>`:'')).join('')||'<div class="vazio">Você ainda não fez pedidos.</div>'}</div>`;
 },
 async ajuda(){
  const l=await rpc('ver_ajuda',{p_conversa:fixo('conversa')});
  return barra('Ajuda')+`<div class="pad"><p class="meta">A equipe responde assim que puder. Volte aqui para ver a resposta.</p>${l.map(m=>`<div class="msg${m.da_equipe?'':' eu'}">${esc(m.texto)}<div class="meta">${quando(m.criado_em)}</div></div>`).join('')}<label for="msg">Sua mensagem</label><textarea class="in" id="msg" maxlength="500"></textarea>${campo('fone','Seu WhatsApp (para casos graves)','type="tel"',pega('fone',''))}<button class="btn" data-a="ajudar">Enviar</button>${aj.suporte&&eu?`<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${zap(aj.suporte)}">Falar no WhatsApp da equipe</a>`:''}</div>`;
 },
 async denunciar(id){
  const a=(await db('anuncios?select=id,titulo,vendedor_id&id=eq.'+encodeURIComponent(id)))[0];
  if(!a)return barra('Denunciar')+'<div class="vazio">Anúncio não encontrado.</div>';
  telas.atual=a;
  return barra('Denunciar','#/anuncio/'+a.id)+`<div class="pad"><p>Sobre: <b>${esc(a.titulo)}</b>. O vendedor não vê quem denunciou.</p><label for="motivo">Motivo</label><select class="in" id="motivo"><option>Golpe ou fraude</option><option>Produto proibido</option><option>Anúncio repetido</option><option>Outro motivo</option></select><label for="texto">O que aconteceu?</label><textarea class="in" id="texto" maxlength="500"></textarea>${campo('contato','Seu WhatsApp com DDD','type="tel"')}<label for="prova">Print da conversa (obrigatório para golpe)</label><input class="in" id="prova" type="file" accept="image/*"><p class="meta">Se perdeu dinheiro, registre também um boletim de ocorrência.</p><button class="btn" data-a="denunciar">Enviar denúncia</button></div>`;
 },
 async termos(){return barra('Termos e privacidade')+`<div class="pad"><div class="box"><h3>Termos de uso</h3><p>O Tá na Praça só divulga. A conversa, a entrega e o pagamento são direto entre comprador e vendedor, e não recebemos o dinheiro das vendas.</p><p>Quem anuncia responde pelo que publica. É proibido anunciar produto ilegal, arma, remédio, animal silvestre, enganar ou usar foto de outra pessoa sem permissão.</p><p>A equipe pode remover anúncios e bloquear contas que descumprirem estas regras.</p></div><div class="box"><h3>Privacidade</h3><p>Guardamos o e-mail e a senha protegida para entrar na conta. Nome, cidade, WhatsApp, anúncios e fotos ficam públicos, para o comprador falar com o vendedor.</p><p>Na denúncia, o texto e o seu WhatsApp são vistos só pela equipe. Contamos visitas e toques no WhatsApp sem identificar quem tocou.</p><p>Para corrigir ou apagar seus dados, fale com a equipe.</p></div></div>`}
};

function filtrar(){
  const q=filtro.q.trim().toLowerCase();
  $('#res').innerHTML=grade((telas.lista||[]).filter(a=>a.tipo===filtro.tipo&&(!filtro.cat||a.categoria===filtro.cat)&&(!q||(a.titulo+' '+a.descricao).toLowerCase().includes(q))));
}

let vez=0;
async function mostrar(){
  const n=++vez,[,nome,id]=location.hash.split('/');
  const tela=PAINEL?'equipe':['anuncio','loja','conta','anunciar','divulgar','denunciar','termos','favoritos','carrinho','pedidos','ajuda'].includes(nome)?nome:'inicio';
  $('#nav').hidden=PAINEL;
  $('#nav').innerHTML=[['#/','🏠','Início','inicio'],['#/favoritos','❤️','Favoritos','favoritos'],['#/anunciar','➕','Anunciar','anunciar'],['#/conta','👤','Minha loja','conta']].map(([h,i,t,k])=>`<a href="${h}" class="${tela===k?'on':''}"><span aria-hidden="true">${i}</span>${t}</a>`).join('');
  $('#main').innerHTML='<div class="vazio">Carregando…</div>';
  try{
    await renovarSessao();await carregarEu();
    const r=await telas[tela](id);
    if(n!==vez)return;
    $('#main').innerHTML=r.html??r;$('#main').scrollTop=0;r.depois?.();
  }catch(e){
    if(n!==vez)return;
    $('#main').innerHTML='<div class="vazio">Não deu para carregar. Confira a internet.<br><button class="btn" data-a="recarregar">Tentar de novo</button></div>';
    console.error(e);
  }
}

const val=i=>($('#'+i)?.value||'').trim();
function reduzir(arq){
  return new Promise((ok,erro)=>{const u=URL.createObjectURL(arq),im=new Image();
    im.onload=()=>{const r=Math.min(1,1000/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*r);c.height=Math.round(im.height*r);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?ok(b):erro(new Error('Foto inválida')),'image/jpeg',.75)};
    im.onerror=()=>erro(new Error('Não consegui abrir essa foto.'));im.src=u});
}
const apagarFotos=l=>l.length?chamar('/storage/v1/object/fotos',{method:'DELETE',body:{prefixes:l}}).catch(()=>{}):null;
const mudar=(id,body)=>db('anuncios?id=eq.'+id,{method:'PATCH',body});

const acoes={
 recarregar:()=>mostrar(),
 aba(el){aba=el.dataset.id;mostrar()},
 cat(el){filtro.cat=el.dataset.id;el.parentNode.querySelectorAll('.pill').forEach(p=>p.classList.toggle('on',p===el));filtrar()},
 tipoaba(el){filtro.tipo=el.dataset.id;el.parentNode.querySelectorAll('.pill').forEach(p=>p.classList.toggle('on',p===el));filtrar()},
 async avisos(el){
  if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window))return toast('Este celular não aceita avisos pelo navegador. No iPhone, adicione a Praça à tela inicial primeiro.');
  const sw=await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;
  let s=await sw.pushManager.getSubscription();
  if(pega('avisos')){
    if(s){await rpc('desinscrever',{p_endpoint:s.endpoint});await s.unsubscribe()}
    poe('avisos',false);el.textContent='🔔 Ativar avisos';return toast('Avisos desativados.');
  }
  if(await Notification.requestPermission()!=='granted')return toast('Os avisos estão bloqueados. Libere as notificações nas configurações do navegador.');
  const {chave}=await avisar({tipo:'chave'});
  if(!s)s=await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:chave});
  const j=s.toJSON();
  await rpc('inscrever',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});
  poe('avisos',true);el.textContent='🔕 Desativar avisos';toast('Avisos ativados!');
 },
 zap(){marca('tocou',telas.atual.vendedor_id);contar(telas.atual.id,'whatsapp')},
 favoritar(el){el.textContent=alterna('favs',el.dataset.id)?'❤️ Favorito':'🤍 Favoritar'},
 async seguir(el){const v=el.dataset.id,sim=!pega('segue',[]).includes(v);await rpc('seguir',{p_vendedor:v,p_aparelho:fixo('ap'),p_sim:sim});alterna('segue',v);el.textContent=sim?'Seguindo ✓':'+ Seguir loja'},
 comprar(el){
  const a=telas.atual,c=pega('cart',[]);
  if(c.length&&c[0].vendedor!==a.vendedor_id){if(!confirm('O carrinho é de uma loja por vez. Esvaziar o carrinho atual?'))return;c.length=0}
  const tam=val('tam'),cor=val('cor');
  if((a.tamanhos.length&&!tam)||(a.cores.length&&!cor))return toast('Essa opção está em falta.');
  c.push({anuncio:a.id,vendedor:a.vendedor_id,loja:a.vendedores?.nome||'Loja',titulo:a.titulo,preco:precoAtual(a),q:Math.max(1,parseInt(val('qtd'),10)||1),tam,cor});poe('cart',c);
  if(el.dataset.v==='ja')location.hash='#/carrinho';else toast('Adicionado ao carrinho.');
 },
 tiraritem(el){const c=pega('cart',[]);c.splice(+el.dataset.id,1);poe('cart',c);mostrar()},
 async pedido(){
  const c=pega('cart',[]),nome=val('nome'),fone=digitos(val('fone')),modo=val('modo'),end=val('end');
  if(nome.length<2)return toast('Escreva seu nome.');
  if(fone.length<10||fone.length>13)return toast('Escreva seu WhatsApp com DDD.');
  if(modo==='Entrega'&&end.length<3)return toast('Escreva onde entregar.');
  const r=await rpc('fazer_pedido',{p_itens:c,p_nome:nome,p_fone:fone,p_modo:modo,p_endereco:end});
  poe('nome',nome);poe('fone',fone);poe('cart',[]);marca('pedidos',r.codigo);marca('tocou',c[0].vendedor);
  const txt='Oi! Fiz um pedido no Tá na Praça:\n'+r.itens.map(itemTxt).join('\n')+'\nTotal: '+r.total+'\nNome: '+nome+'\n'+(modo==='Entrega'?'Entregar em: '+end:'Vou retirar');
  $('#main').innerHTML=barra('Pedido registrado')+`<div class="vazio"><h2>✅ Pedido registrado</h2><p>Agora avise o vendedor: abra o WhatsApp e toque em enviar.</p><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${zap(r.whatsapp)}?text=${encodeURIComponent(txt)}">Avisar no WhatsApp</a><a class="btn line" href="#/pedidos">Acompanhar meu pedido</a></div>`;
 },
 async recebi(el){await rpc('receber_pedido',{p_codigo:el.dataset.id});mostrar()},
 async perguntar(){if(val('perg').length<3)return toast('Escreva a pergunta.');await db('perguntas',{method:'POST',body:{anuncio_id:telas.atual.id,pergunta:val('perg')}});toast('Pergunta enviada.');mostrar()},
 async responder(el){await db('perguntas?id=eq.'+el.dataset.id,{method:'PATCH',body:{resposta:val('r-'+el.dataset.id)}});toast('Resposta salva.');mostrar()},
 async tirarpergunta(el){if(!confirm('Apagar esta pergunta?'))return;await db('perguntas?id=eq.'+el.dataset.id,{method:'DELETE'});mostrar()},
 async avaliar(el){
  await rpc('avaliar',{p_vendedor:el.dataset.id,p_aparelho:fixo('ap'),p_gostou:el.dataset.v==='true',p_motivo:el.dataset.v==='true'?'':val('motivo'),p_texto:val('coment')});
  marca('avaliou',el.dataset.id);toast('Obrigado pela avaliação!');mostrar();
 },
 async ajudar(){if(!val('msg'))return toast('Escreva a mensagem.');await rpc('enviar_ajuda',{p_conversa:fixo('conversa'),p_texto:val('msg'),p_fone:val('fone')});toast('Mensagem enviada.');mostrar()},
 async entrar(){
  if(!val('mail')||!val('senha'))return toast('Escreva o e-mail e a senha.');
  novaSessao(await chamar('/auth/v1/token?grant_type=password',{method:'POST',body:{email:val('mail'),password:$('#senha').value}}));mostrar();
 },
 async criar(){
  if(!val('mail').includes('@')||val('senha').length<6)return toast('Escreva o e-mail e uma senha de 6 ou mais.');
  if(!$('#aceito').checked)return toast('Marque que aceita os Termos.');
  const j=await chamar('/auth/v1/signup',{method:'POST',body:{email:val('mail'),password:$('#senha').value}});
  if(j.access_token){novaSessao(j);mostrar()}else toast('Conta criada. Confirme pelo link no seu e-mail e depois entre.');
 },
 async perfil(){
  const f=digitos(val('fone'));
  if(val('nome').length<2)return toast('Escreva seu nome.');
  if(f.length<10||f.length>13)return toast('Escreva o WhatsApp com DDD.');
  await db('vendedores',{method:'POST',body:{id:sessao.id,nome:val('nome'),cidade:val('cidade')||'Nova Mamoré',whatsapp:f}});mostrar();
 },
 async sair(){await chamar('/auth/v1/logout?scope=local',{method:'POST'}).catch(()=>{});guardar(null);if(!PAINEL)location.hash='#/';mostrar()},
 async falta(el){await mudar(el.dataset.id,{em_falta:el.dataset.v==='true'});mostrar()},
 async renovar(el){await mudar(el.dataset.id,{renovado_em:new Date().toISOString()});toast('Anúncio renovado.');mostrar()},
 async apagar(el){
  if(!confirm('Excluir este anúncio?'))return;
  const a=telas.meus.find(x=>x.id===el.dataset.id);
  await db('anuncios?id=eq.'+a.id,{method:'DELETE'});await apagarFotos(a.fotos);mostrar();
 },
 async remover(el){if(!confirm('Remover este anúncio?'))return;await db('anuncios?id=eq.'+el.dataset.id,{method:'DELETE'});mostrar()},
 async denunciar(){
  const c=digitos(val('contato'));
  if(val('texto').length<5)return toast('Conte o que aconteceu.');
  if(c.length<10||c.length>13)return toast('Escreva seu WhatsApp com DDD.');
  const a=telas.atual,arq=$('#prova').files[0];
  if(val('motivo')==='Golpe ou fraude'&&!arq)return toast('Para golpe, anexe o print da conversa.');
  let prova='';
  if(arq){prova=uid().replace(/-/g,'')+'.jpg';await chamar('/storage/v1/object/provas/'+prova,{method:'POST',body:await reduzir(arq),headers:{'Content-Type':'image/jpeg'}})}
  await db('denuncias',{method:'POST',body:{anuncio_id:a.id,vendedor_id:a.vendedor_id,motivo:val('motivo'),texto:val('texto'),contato:c,prova}});
  toast('Denúncia enviada. A equipe vai analisar.');location.hash='#/anuncio/'+a.id;
 }
};

const MENSAGENS={'Invalid login credentials':'E-mail ou senha errados.','User already registered':'Este e-mail já tem conta. Toque em Entrar.','Email not confirmed':'Confirme pelo link no seu e-mail antes de entrar.'};
document.addEventListener('click',async ev=>{
  const el=ev.target.closest('[data-a]');if(!el||el.disabled)return;
  el.disabled=true;
  try{await acoes[el.dataset.a](el)}catch(e){console.error(e);toast(MENSAGENS[e.message]||'Não deu certo: '+e.message)}
  el.disabled=false;
});
document.addEventListener('change',ev=>{if(ev.target.id==='dmeu')$('#dmeus').hidden=!ev.target.checked});
document.addEventListener('input',ev=>{if(ev.target.id==='q'){filtro.q=ev.target.value;filtrar()}});

/* mostra as fotos escolhidas, para conferir antes de publicar */
document.addEventListener('change',ev=>{if(ev.target.id!=='arqs')return;const f=[...ev.target.files];$('#previa').innerHTML=f.map(x=>`<img src="${URL.createObjectURL(x)}" alt="">`).join('')+`<p class="meta">${f.length} foto(s) escolhida(s).</p>`});

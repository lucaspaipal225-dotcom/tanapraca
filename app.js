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
const ler=()=>{try{return JSON.parse(localStorage.getItem('tnp.sessao'))}catch(e){return null}};
const PAINEL=document.body.dataset.painel==='1';
let sessao=ler(), eu=null, equipe=false, aba='inicio', filtro={q:'',cat:''};

function guardar(s){sessao=s;try{s?localStorage.setItem('tnp.sessao',JSON.stringify(s)):localStorage.removeItem('tnp.sessao')}catch(e){}}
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
  eu=null;equipe=false;
  if(!sessao)return;
  const [v,q]=await Promise.all([db('vendedores?select=*&id=eq.'+sessao.id),db('equipe?select=papel&user_id=eq.'+sessao.id)]);
  eu=v[0]||null;equipe=q.length>0;
}

/* anúncio fica no ar 30 dias (ofereço) ou 15 (procuro), contados da última renovação */
const dias=a=>Math.ceil((new Date(a.renovado_em).getTime()+(a.tipo==='procuro'?15:30)*864e5-Date.now())/864e5);
const quando=d=>new Date(d).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const capa=a=>a.fotos.length?`<img src="${esc(foto(a.fotos[0]))}" alt="" loading="lazy">`:(CATS[a.categoria]||['','📦'])[1];
const cartao=a=>`<a class="card" href="#/anuncio/${a.id}"><div class="foto">${capa(a)}</div><div class="tx">${a.tipo==='procuro'?'<span class="tag">Procuro</span>':''}${a.em_falta?'<span class="tag red">Em falta</span>':''}<b>${esc(a.titulo)}</b><div class="preco">${esc(a.preco)}</div><div class="meta">📍 ${esc(a.local)}</div></div></a>`;
const grade=l=>l.length?'<div class="grid">'+l.map(cartao).join('')+'</div>':'<div class="vazio">Nenhum anúncio aqui ainda.</div>';
const avisoBox=(a,adm)=>`<div class="box"><span class="tag">${esc(a.tipo)}</span>${a.cancelado?'<span class="tag red">Cancelado</span>':''}<h3>${esc(a.titulo)}</h3><p><b>${quando(a.quando)}</b><br>${esc(a.detalhes)}</p>${adm?`<button class="btn line" data-a="cancelar" data-id="${a.id}" data-v="${!a.cancelado}">${a.cancelado?'Reativar':'Cancelar aviso'}</button>`:`<a class="btn line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent((a.cancelado?'CANCELADO: ':'')+a.titulo+'\n'+quando(a.quando)+'\n'+a.detalhes+'\nAviso do Tá na Praça')}">Mandar no WhatsApp</a>`}</div>`;
const listarAvisos=()=>db('avisos?select=*&order=quando.asc&quando=gte.'+new Date(Date.now()-864e5/4).toISOString());
const listarAnuncios=async f=>(await db('anuncios?select=*&order=renovado_em.desc&limit=200'+(f||''))).filter(a=>dias(a)>0);
const barra=(t,volta='#/')=>`<div class="bar"><a href="${volta}" aria-label="Voltar">‹</a><h1>${t}</h1></div>`;
const campo=(id,r,extra='',v='')=>`<label for="${id}">${r}</label><input class="in" id="${id}" value="${esc(v)}" ${extra}>`;

const telas={
 async inicio(){
  const [an,av]=await Promise.all([listarAnuncios(),listarAvisos()]);
  telas.lista=an;
  return {html:`<div class="hero"><h1>Tá na Praça</h1><p>Compre • Venda • Fique sabendo</p><p>📍 Nova Mamoré e região</p></div><div class="pad">
  <input class="busca" id="q" type="search" aria-label="Buscar" placeholder="O que você está procurando?" value="${esc(filtro.q)}">
  <div class="pills">${[['','Todos'],...Object.entries(CATS).map(([k,v])=>[k,v[1]+' '+v[0]])].map(([k,n])=>`<button class="pill${filtro.cat===k?' on':''}" data-a="cat" data-id="${k}">${n}</button>`).join('')}</div>
  <h2>Avisos da cidade</h2>${av.length?'<div class="avisos">'+av.map(a=>avisoBox(a)).join('')+'</div>':'<div class="meta">Nenhum aviso no momento.</div>'}
  <h2>Anúncios</h2><div id="res"></div>
  <p class="meta">Veja o produto antes de pagar. A venda é direta com o vendedor. <a href="#/termos">Termos e privacidade</a></p></div>`,depois:filtrar};
 },
 async anuncio(id){
  const a=(await db('anuncios?select=*,vendedores(nome,whatsapp)&id=eq.'+encodeURIComponent(id)))[0];
  if(!a||(dias(a)<=0&&a.vendedor_id!==sessao?.id))return barra('Anúncio')+'<div class="vazio">Este anúncio não está mais no ar.</div>';
  telas.atual=a;
  const meu=sessao&&a.vendedor_id===sessao.id;
  if(!meu)db('rpc/contar',{method:'POST',body:{p_anuncio:a.id,p_tipo:'visita'}}).catch(()=>{});
  const v=a.vendedores||{nome:'Vendedor',whatsapp:''};
  const msg=(a.tipo==='procuro'?'Oi! Vi seu pedido no Tá na Praça e tenho isso: ':'Oi! Vi seu anúncio no Tá na Praça: ')+a.titulo;
  return barra('Anúncio')+(a.fotos.length?'<div class="gal">'+a.fotos.map(f=>`<img src="${esc(foto(f))}" alt="Foto do anúncio">`).join('')+'</div>':'')+`<div class="pad">
  <span class="tag">${a.tipo==='procuro'?'Procuro':'Ofereço'}</span><span class="tag">${esc(CATS[a.categoria][0])}</span>${a.em_falta?'<span class="tag red">Em falta</span>':''}
  <h2>${esc(a.titulo)}</h2><div class="preco">${esc(a.preco)}</div><div class="meta">📍 ${esc(a.local)}</div>
  <div class="box" style="margin-top:12px"><p style="white-space:pre-line">${esc(a.descricao)}</p></div>
  <div class="box"><b>${esc(v.nome)}</b><a class="btn line" href="#/loja/${a.vendedor_id}">Ver a loja</a></div>
  ${a.em_falta?'':`<a class="btn wa" data-a="zap" target="_blank" rel="noopener" href="https://wa.me/${zap(v.whatsapp)}?text=${encodeURIComponent(msg)}">Chamar no WhatsApp</a>`}
  <a class="btn line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(a.titulo+' - '+a.preco+'\n'+location.href)}">Compartilhar</a>
  ${meu?'':`<a class="btn red" href="#/denunciar/${a.id}">Denunciar</a>`}</div>`;
 },
 async loja(id){
  const [v,an]=await Promise.all([db('vendedores?select=*&id=eq.'+encodeURIComponent(id)),listarAnuncios('&vendedor_id=eq.'+encodeURIComponent(id))]);
  if(!v[0])return barra('Loja')+'<div class="vazio">Loja não encontrada.</div>';
  return barra(esc(v[0].nome))+`<div class="pad"><p class="meta">📍 ${esc(v[0].cidade)}</p>${grade(an)}<a class="btn line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Veja a loja '+v[0].nome+' no Tá na Praça: '+location.href)}">Compartilhar a loja</a></div>`;
 },
 async conta(){
  if(!sessao)return barra('Minha conta')+`<div class="pad"><div class="box"><h3>Entrar</h3>${campo('mail','E-mail','type="email" autocomplete="email"')}${campo('senha','Senha (6 ou mais)','type="password" autocomplete="current-password"')}<button class="btn" data-a="entrar">Entrar</button><button class="btn line" data-a="criar">Criar conta</button><label class="check"><input type="checkbox" id="aceito"><span>Para criar conta: li e aceito os <a href="#/termos">Termos e a Privacidade</a>.</span></label></div><p class="meta">Só precisa de conta quem vai anunciar.</p></div>`;
  if(!eu)return barra('Seus dados')+`<div class="pad"><div class="box">${campo('nome','Seu nome ou da loja','maxlength="60"')}${campo('cidade','Cidade','maxlength="60"','Nova Mamoré')}${campo('fone','WhatsApp com DDD','type="tel" placeholder="(69) 9 0000-0000"')}<button class="btn" data-a="perfil">Salvar</button><button class="btn line" data-a="sair">Sair</button></div></div>`;
  const an=await db('anuncios?select=*,contadores(visitas,cliques_whatsapp)&order=criado_em.desc&vendedor_id=eq.'+sessao.id);
  telas.meus=an;
  return barra('Minha loja')+`<div class="pad">${eu.situacao!=='ativo'?`<div class="box"><span class="tag red">Conta ${esc(eu.situacao)}</span></div>`:'<a class="btn" href="#/anunciar">Anunciar</a><a class="btn line" href="#/divulgar">📣 Divulgação grátis da semana</a>'}
  <a class="btn line" href="#/loja/${sessao.id}">Ver minha loja</a>${equipe?'<a class="btn line" href="painel.html">Painel do dono</a>':''}<h2>Meus anúncios</h2>${an.map(a=>{const c=[].concat(a.contadores||[])[0]||{};const d=dias(a);return `<div class="box"><b>${esc(a.titulo)}</b><div class="meta">${d>0?'No ar por mais '+d+' dia(s)':'Vencido'} · ${Number(c.visitas)||0} visita(s) · ${Number(c.cliques_whatsapp)||0} no WhatsApp</div><div class="row"><a class="btn line" href="#/anunciar/${a.id}">Editar</a><button class="btn line" data-a="falta" data-id="${a.id}" data-v="${!a.em_falta}">${a.em_falta?'Tem de novo':'Em falta'}</button></div><div class="row"><button class="btn line" data-a="renovar" data-id="${a.id}">Renovar</button><button class="btn red" data-a="apagar" data-id="${a.id}">Excluir</button></div></div>`}).join('')||'<div class="vazio">Você ainda não anunciou.</div>'}
  <button class="btn red" data-a="sair">Sair da conta</button></div>`;
 },
 async anunciar(id){
  if(!eu){location.replace('#/conta');return ''}
  let a={tipo:'ofereco',categoria:'produtos',titulo:'',preco:'',descricao:'',local:eu.cidade,fotos:[]};
  if(id){a=(await db('anuncios?select=*&id=eq.'+encodeURIComponent(id)+'&vendedor_id=eq.'+sessao.id))[0];if(!a){location.replace('#/conta');return ''}}
  telas.editando=a;
  const op=(l,s)=>l.map(([k,n])=>`<option value="${k}"${k===s?' selected':''}>${n}</option>`).join('');
  return barra(id?'Editar anúncio':'Anunciar','#/conta')+`<div class="pad"><label for="tipo">Tipo</label><select class="in" id="tipo">${op([['ofereco','Ofereço'],['procuro','Procuro']],a.tipo)}</select>
  <label for="categoria">Categoria</label><select class="in" id="categoria">${op(Object.entries(CATS).map(([k,v])=>[k,v[0]]),a.categoria)}</select>
  ${campo('titulo','Título','maxlength="70"',a.titulo)}${campo('preco','Preço (opcional)','maxlength="24" placeholder="Ex.: R$ 25,00"',a.preco)}
  <label for="descricao">Descrição</label><textarea class="in" id="descricao" maxlength="400">${esc(a.descricao)}</textarea>${campo('local','Cidade ou região','maxlength="40"',a.local)}
  <label for="arqs">Fotos (até 3)${a.fotos.length?' — escolher novas troca as atuais':''}</label><input class="in" id="arqs" type="file" accept="image/*" multiple>
  <button class="btn" data-a="publicar">${id?'Salvar':'Publicar'}</button></div>`;
 },
 async divulgar(id){
  if(!eu){location.replace('#/conta');return ''}
  const [an,peds]=await Promise.all([listarAnuncios('&vendedor_id=eq.'+sessao.id),db('divulgacoes?select=*,anuncios(titulo)&order=criado_em.desc&limit=10&vendedor_id=eq.'+sessao.id)]);
  const usada=peds.find(p=>p.situacao!=='recusado'&&Date.now()-new Date(p.criado_em)<7*864e5);
  const historico=peds.length?'<h2>Meus pedidos</h2>'+peds.map(p=>`<div class="box"><b>${esc(p.anuncios?.titulo)}</b><div class="meta">${p.destino==='meu'?'No meu grupo':'Grupos do Tá na Praça'} · ${quando(p.criado_em)}</div><span class="tag${p.situacao==='recusado'?' red':''}">${SITUACOES[p.situacao]}</span></div>`).join(''):'';
  let corpo;
  if(usada)corpo=`<div class="box">Você já pediu a divulgação grátis desta semana. O próximo pedido libera em ${Math.max(1,Math.ceil((new Date(usada.criado_em).getTime()+7*864e5-Date.now())/864e5))} dia(s).</div>`;
  else if(!an.length)corpo='<div class="vazio">Primeiro publique um anúncio.</div><a class="btn" href="#/anunciar">Anunciar</a>';
  else corpo=`<p>Uma vez por semana, a equipe divulga um anúncio seu, sem pagar nada.</p><label for="danuncio">Qual anúncio?</label><select class="in" id="danuncio">${an.map(a=>`<option value="${a.id}"${a.id===id?' selected':''}>${esc(a.titulo)}</option>`).join('')}</select>
  <label for="ddestino">Onde divulgar?</label><select class="in" id="ddestino"><option value="meu">Em um grupo meu (coloco o link)</option><option value="praca">Nos grupos do Tá na Praça</option></select>
  ${campo('dlink','Link do grupo do WhatsApp','type="url" inputmode="url" placeholder="https://chat.whatsapp.com/..."')}<p class="meta">A equipe pede para entrar no grupo e só posta se o administrador aceitar.</p><button class="btn" data-a="pedir">Pedir divulgação grátis</button>`;
  return barra('Divulgação grátis','#/conta')+`<div class="pad">${corpo}${historico}</div>`;
 },
 async denunciar(id){
  const a=(await db('anuncios?select=id,titulo,vendedor_id&id=eq.'+encodeURIComponent(id)))[0];
  if(!a)return barra('Denunciar')+'<div class="vazio">Anúncio não encontrado.</div>';
  telas.atual=a;
  return barra('Denunciar','#/anuncio/'+a.id)+`<div class="pad"><p>Sobre: <b>${esc(a.titulo)}</b>. O vendedor não vê quem denunciou.</p><label for="motivo">Motivo</label><select class="in" id="motivo"><option>Golpe ou fraude</option><option>Produto proibido</option><option>Anúncio repetido</option><option>Outro motivo</option></select><label for="texto">O que aconteceu?</label><textarea class="in" id="texto" maxlength="500"></textarea>${campo('contato','Seu WhatsApp com DDD','type="tel"')}<p class="meta">Guarde os prints da conversa: a equipe pode pedir.</p><button class="btn" data-a="denunciar">Enviar denúncia</button></div>`;
 },
 async equipe(){
  if(!sessao)return `<div class="bar"><h1>Painel do dono</h1></div><div class="pad"><div class="box"><h3>Entrar</h3>${campo('mail','E-mail','type="email" autocomplete="email"')}${campo('senha','Senha','type="password" autocomplete="current-password"')}<button class="btn" data-a="entrar">Entrar</button></div></div>`;
  if(!equipe)return `<div class="bar"><h1>Painel do dono</h1></div><div class="vazio">Esta conta não tem acesso ao painel.<button class="btn" data-a="sair">Sair</button><a class="btn line" href="./">Ir para a Praça</a></div>`;
  const [av,den,vend,an,ac,divs,grupos]=await Promise.all([listarAvisos(),db('denuncias?select=*,anuncios(id,titulo),vendedores(nome,whatsapp)&order=criado_em.desc&limit=50'),db('vendedores?select=*&order=criado_em.desc'),db('anuncios?select=*,contadores(visitas,cliques_whatsapp)&order=criado_em.desc&limit=500'),db('acessos?select=total'),db('divulgacoes?select=*,anuncios(id,titulo,preco,descricao),vendedores(nome,whatsapp)&order=criado_em.asc&limit=200'),db('grupos?select=*&order=nome.asc')]);
  const um=a=>[].concat(a.contadores||[])[0]||{},soma=(l,f)=>l.reduce((t,x)=>t+(Number(f(x))||0),0);
  const numeros=[[vend.length,'vendedores'],[an.filter(a=>dias(a)>0).length,'anúncios no ar'],[soma(ac,x=>x.total),'acessos à Praça'],[soma(an,a=>um(a).cliques_whatsapp),'toques no WhatsApp']];
  const fila=divs.filter(d=>d.situacao==='pendente');
  const abas=[['inicio','Resumo'],['divu','Divulgar ('+fila.length+')'],['grup','Grupos'],['vend','Vendedores'],['anun','Anúncios'],['avis','Avisos'],['den','Denúncias ('+den.length+')']];
  const vazio='<div class="meta">Nada por aqui ainda.</div>';
  let h='';
  if(aba==='inicio')h='<div class="stats">'+numeros.map(x=>`<div class="box"><b>${x[0]}</b><span class="meta">${x[1]}</span></div>`).join('')+'</div>';
  if(aba==='divu')h=fila.map(d=>{const a=d.anuncios||{},link=new URL('./#/anuncio/'+a.id,location.href).href;return `<div class="box"><b>${esc(a.titulo)}</b><div class="meta">${esc(d.vendedores?.nome)} · pedido em ${quando(d.criado_em)}</div><p>${d.destino==='meu'?'Grupo do vendedor':'Grupos do Tá na Praça'}</p>${d.link?`<a class="btn line" target="_blank" rel="noopener" href="${esc(d.link)}">1. Abrir o grupo do vendedor</a>`:''}<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(a.titulo+' - '+a.preco+'\n'+a.descricao+'\nVeja no Tá na Praça: '+link)}">${d.link?'2. ':''}Postar no WhatsApp</a><button class="btn" data-a="marcar" data-id="${d.id}" data-v="postado">Marcar como postado</button><button class="btn red" data-a="marcar" data-id="${d.id}" data-v="recusado">Não deu para postar</button><a class="btn line" target="_blank" rel="noopener" href="https://wa.me/${zap(d.vendedores?.whatsapp)}">Falar com o vendedor</a></div>`}).join('')||vazio;
  if(aba==='grup')h=`<div class="box"><h3>Adicionar grupo</h3>${campo('gnome','Nome do grupo','maxlength="60"')}${campo('glink','Link do grupo (opcional)','type="url" placeholder="https://chat.whatsapp.com/..."')}${campo('gmax','Máximo de posts por dia','type="number" min="1" max="20"','2')}<button class="btn" data-a="grupo">Adicionar</button></div>`+grupos.map(g=>`<div class="box"><b>${esc(g.nome)}</b><div class="meta">até ${g.max_por_dia} post(s) por dia</div>${g.link?`<a class="btn line" target="_blank" rel="noopener" href="${esc(g.link)}">Abrir grupo</a>`:''}<button class="btn red" data-a="tirargrupo" data-id="${g.id}">Remover</button></div>`).join('');
  if(aba==='vend')h=vend.map(v=>`<div class="box"><b>${esc(v.nome)}</b> ${v.situacao!=='ativo'?`<span class="tag red">${esc(v.situacao)}</span>`:''}<div class="meta">${esc(v.cidade)} · ${esc(v.whatsapp)}</div><a class="btn line" target="_blank" rel="noopener" href="https://wa.me/${zap(v.whatsapp)}">Chamar no WhatsApp</a><button class="btn ${v.situacao==='ativo'?'red':'line'}" data-a="situacao" data-id="${v.id}" data-v="${v.situacao==='ativo'?'suspenso':'ativo'}">${v.situacao==='ativo'?'Suspender':'Liberar'}</button></div>`).join('')||vazio;
  if(aba==='anun')h=an.map(a=>`<div class="box"><b>${esc(a.titulo)}</b><div class="meta">${esc(a.preco)} · ${Number(um(a).visitas)||0} visita(s) · ${dias(a)>0?'no ar':'vencido'}</div><div class="row"><a class="btn line" href="./#/anuncio/${a.id}">Ver</a><button class="btn red" data-a="remover" data-id="${a.id}">Remover</button></div></div>`).join('')||vazio;
  if(aba==='avis')h=`<div class="box"><h3>Novo aviso</h3><label for="atipo">Tipo</label><select class="in" id="atipo">${TIPOS_AVISO.map(t=>`<option>${t}</option>`).join('')}</select>${campo('atit','Título','maxlength="80"')}${campo('aquando','Dia e hora','type="datetime-local"')}<label for="adet">Detalhes</label><textarea class="in" id="adet" maxlength="500"></textarea><button class="btn" data-a="aviso">Publicar aviso</button></div>`+av.map(a=>avisoBox(a,true)).join('');
  if(aba==='den')h=den.map(d=>`<div class="box"><span class="tag red">${esc(d.motivo)}</span><h3>${esc(d.vendedores?.nome)}</h3><p>${esc(d.texto)}<br>Anúncio: ${esc(d.anuncios?.titulo||'removido')}<br>Quem denunciou: ${esc(d.contato)}</p><a class="btn line" target="_blank" rel="noopener" href="https://wa.me/${zap(d.vendedores?.whatsapp)}">Falar com o vendedor</a>${d.anuncios?`<button class="btn red" data-a="remover" data-id="${d.anuncios.id}">Remover anúncio</button>`:''}<button class="btn red" data-a="situacao" data-id="${d.vendedor_id}" data-v="suspenso">Suspender vendedor</button></div>`).join('')||vazio;
  return `<div class="bar"><h1>Painel do dono</h1></div><div class="pad"><div class="pills">${abas.map(([k,n])=>`<button class="pill${aba===k?' on':''}" data-a="aba" data-id="${k}">${n}</button>`).join('')}</div>${h}<button class="btn line" data-a="sair">Sair</button></div>`;
 },
 async termos(){return barra('Termos e privacidade')+`<div class="pad"><div class="box"><h3>Termos de uso</h3><p>O Tá na Praça só divulga. A conversa, a entrega e o pagamento são direto entre comprador e vendedor, e não recebemos o dinheiro das vendas.</p><p>Quem anuncia responde pelo que publica. É proibido anunciar produto ilegal, arma, remédio, animal silvestre, enganar ou usar foto de outra pessoa sem permissão.</p><p>A equipe pode remover anúncios e bloquear contas que descumprirem estas regras.</p></div><div class="box"><h3>Privacidade</h3><p>Guardamos o e-mail e a senha protegida para entrar na conta. Nome, cidade, WhatsApp, anúncios e fotos ficam públicos, para o comprador falar com o vendedor.</p><p>Na denúncia, o texto e o seu WhatsApp são vistos só pela equipe. Contamos visitas e toques no WhatsApp sem identificar quem tocou.</p><p>Para corrigir ou apagar seus dados, fale com a equipe.</p></div></div>`}
};

function filtrar(){
  const q=filtro.q.trim().toLowerCase();
  $('#res').innerHTML=grade((telas.lista||[]).filter(a=>(!filtro.cat||a.categoria===filtro.cat)&&(!q||(a.titulo+' '+a.descricao).toLowerCase().includes(q))));
}

let vez=0;
async function mostrar(){
  const n=++vez,[,nome,id]=location.hash.split('/');
  const tela=PAINEL?'equipe':['anuncio','loja','conta','anunciar','divulgar','denunciar','termos'].includes(nome)?nome:'inicio';
  $('#nav').hidden=PAINEL;
  $('#nav').innerHTML=[['#/','🏠','Início','inicio'],['#/anunciar','➕','Anunciar','anunciar'],['#/conta','👤','Minha loja','conta']].map(([h,i,t,k])=>`<a href="${h}" class="${tela===k?'on':''}"><span aria-hidden="true">${i}</span>${t}</a>`).join('');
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
 async situacao(el){if(!confirm(el.dataset.v==='ativo'?'Liberar este vendedor?':'Suspender este vendedor? Os anúncios dele saem do ar.'))return;await db('rpc/mudar_situacao',{method:'POST',body:{p_vendedor:el.dataset.id,p_situacao:el.dataset.v}});mostrar()},
 cat(el){filtro.cat=el.dataset.id;document.querySelectorAll('.pill').forEach(p=>p.classList.toggle('on',p===el));filtrar()},
 zap(){db('rpc/contar',{method:'POST',body:{p_anuncio:telas.atual.id,p_tipo:'whatsapp'}}).catch(()=>{})},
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
 async publicar(){
  const a=telas.editando,d={tipo:val('tipo'),categoria:val('categoria'),titulo:val('titulo'),preco:val('preco')||'A combinar',descricao:val('descricao'),local:val('local')||'Nova Mamoré'};
  if(d.titulo.length<4)return toast('O título precisa de 4 letras ou mais.');
  if(d.descricao.length<5)return toast('Escreva uma descrição.');
  const arqs=[...$('#arqs').files];
  if(arqs.length>3)return toast('Escolha no máximo 3 fotos.');
  const novas=[];
  try{
    for(const f of arqs){const p=sessao.id+'/'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)+'.jpg';await chamar('/storage/v1/object/fotos/'+p,{method:'POST',body:await reduzir(f),headers:{'Content-Type':'image/jpeg'}});novas.push(p)}
    if(novas.length)d.fotos=novas;
    if(a.id){await mudar(a.id,d);if(novas.length)await apagarFotos(a.fotos)}else await db('anuncios',{method:'POST',body:d});
  }catch(e){await apagarFotos(novas);throw e}
  toast(a.id?'Anúncio salvo.':'Anúncio publicado.');location.hash='#/conta';
 },
 async falta(el){await mudar(el.dataset.id,{em_falta:el.dataset.v==='true'});mostrar()},
 async renovar(el){await mudar(el.dataset.id,{renovado_em:new Date().toISOString()});toast('Anúncio renovado.');mostrar()},
 async apagar(el){
  if(!confirm('Excluir este anúncio?'))return;
  const a=telas.meus.find(x=>x.id===el.dataset.id);
  await db('anuncios?id=eq.'+a.id,{method:'DELETE'});await apagarFotos(a.fotos);mostrar();
 },
 async remover(el){if(!confirm('Remover este anúncio?'))return;await db('anuncios?id=eq.'+el.dataset.id,{method:'DELETE'});mostrar()},
 async pedir(){
  const destino=val('ddestino'),link=val('dlink');
  if(destino==='meu'&&!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_?=&.\/-]+$/.test(link))return toast('Cole o link do grupo (começa com https://chat.whatsapp.com/).');
  await db('divulgacoes',{method:'POST',body:{anuncio_id:val('danuncio'),destino,link:destino==='meu'?link:''}});
  toast('Pedido enviado. A equipe vai divulgar.');mostrar();
 },
 async marcar(el){await db('divulgacoes?id=eq.'+el.dataset.id,{method:'PATCH',body:{situacao:el.dataset.v}});mostrar()},
 async grupo(){
  const link=val('glink');
  if(val('gnome').length<2)return toast('Escreva o nome do grupo.');
  if(link&&!link.startsWith('https://chat.whatsapp.com/'))return toast('O link precisa começar com https://chat.whatsapp.com/');
  await db('grupos',{method:'POST',body:{nome:val('gnome'),link,max_por_dia:Math.min(20,Math.max(1,parseInt(val('gmax'),10)||2))}});mostrar();
 },
 async tirargrupo(el){if(!confirm('Remover este grupo?'))return;await db('grupos?id=eq.'+el.dataset.id,{method:'DELETE'});mostrar()},
 async denunciar(){
  const c=digitos(val('contato'));
  if(val('texto').length<5)return toast('Conte o que aconteceu.');
  if(c.length<10||c.length>13)return toast('Escreva seu WhatsApp com DDD.');
  const a=telas.atual;
  await db('denuncias',{method:'POST',body:{anuncio_id:a.id,vendedor_id:a.vendedor_id,motivo:val('motivo'),texto:val('texto'),contato:c}});
  toast('Denúncia enviada. A equipe vai analisar.');location.hash='#/anuncio/'+a.id;
 },
 async aviso(){
  if(val('atit').length<3||!val('aquando'))return toast('Preencha o título, o dia e a hora.');
  await db('avisos',{method:'POST',body:{tipo:val('atipo'),titulo:val('atit'),detalhes:val('adet'),quando:new Date(val('aquando')).toISOString()}});mostrar();
 },
 async cancelar(el){await db('avisos?id=eq.'+el.dataset.id,{method:'PATCH',body:{cancelado:el.dataset.v==='true'}});mostrar()}
};

const MENSAGENS={'Invalid login credentials':'E-mail ou senha errados.','User already registered':'Este e-mail já tem conta. Toque em Entrar.','Email not confirmed':'Confirme pelo link no seu e-mail antes de entrar.'};
document.addEventListener('click',async ev=>{
  const el=ev.target.closest('[data-a]');if(!el||el.disabled)return;
  el.disabled=true;
  try{await acoes[el.dataset.a](el)}catch(e){console.error(e);toast(MENSAGENS[e.message]||'Não deu certo: '+e.message)}
  el.disabled=false;
});
document.addEventListener('change',ev=>{if(ev.target.id==='ddestino'){const m=ev.target.value==='meu';$('#dlink').hidden=!m;$('label[for=dlink]').hidden=!m}});
document.addEventListener('input',ev=>{if(ev.target.id==='q'){filtro.q=ev.target.value;filtrar()}});
addEventListener('hashchange',mostrar);
if(!PAINEL&&!sessionStorage.getItem('tnp.visita')){sessionStorage.setItem('tnp.visita','1');db('rpc/acessar',{method:'POST',body:{}}).catch(()=>{})}
mostrar();

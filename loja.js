'use strict';
/* telas e ações do vendedor */
const lista=t=>[...new Set(t.split(',').map(x=>x.trim()).filter(Boolean))].slice(0,12);
function formAnuncio(a){
  const op=(l,s)=>l.map(([k,n])=>`<option value="${k}"${k===s?' selected':''}>${n}</option>`).join('');
  const so=l=>l.map(x=>[x,x]);
  return `<div class="pad"><label for="tipo">Tipo</label><select class="in" id="tipo">${op([['ofereco','Ofereço'],['procuro','Procuro']],a.tipo)}</select>
  <label for="categoria">Categoria</label><select class="in" id="categoria">${op(Object.entries(CATS).map(([k,v])=>[k,v[0]]),a.categoria)}</select>
  ${campo('titulo','Título','maxlength="70"',a.titulo)}${campo('preco','Preço normal (opcional)','maxlength="24" placeholder="Ex.: R$ 25,00"',a.preco)}
  <label for="descricao">Descrição</label><textarea class="in" id="descricao" maxlength="400">${esc(a.descricao)}</textarea>${campo('local','Cidade ou região','maxlength="40"',a.local)}
  <label for="arqs">Fotos (até 3)${a.fotos.length?' — escolher novas troca as atuais':''}</label><input class="in" id="arqs" type="file" accept="image/*" multiple><div id="previa" class="previa"></div>
  <label class="check"><input type="checkbox" id="oferta"${emOferta(a)?' checked':''}><span>🔥 Pôr na oferta do dia (vale só hoje)</span></label>${campo('poferta','Preço da oferta de hoje','maxlength="24" placeholder="Ex.: R$ 70,00"',emOferta(a)?a.preco_oferta:'')}
  ${campo('tamanhos','Tamanhos, separados por vírgula (opcional)','placeholder="P, M, G"',(a.tamanhos||[]).join(', '))}${campo('cores','Cores (opcional)','placeholder="Azul, Preta"',(a.cores||[]).join(', '))}
  ${campo('estoque','Quantidade em estoque (opcional)','type="number" min="0" inputmode="numeric"',a.estoque??'')}
  <label for="prazo">Prazo de entrega</label><select class="in" id="prazo">${op(so(['A combinar','No mesmo dia','Até 3 dias','Até 7 dias']),a.prazo)}</select>
  <label for="onde">Onde entrega</label><select class="in" id="onde">${op(so(['Na cidade','Cidade e ramais','Só retirada']),a.entrega_onde)}</select>
  ${campo('obs','Observação da entrega (opcional)','maxlength="60"',a.entrega_obs||'')}
  <button class="btn" data-a="publicar">${a.id?'Salvar':'Publicar'}</button></div>`;
}
const novoAnuncio=local=>({tipo:'ofereco',categoria:'produtos',titulo:'',preco:'',preco_oferta:'',descricao:'',local,fotos:[],prazo:'A combinar',entrega_onde:'Na cidade'});
Object.assign(telas,{
 async conta(){
  if(!sessao)return barra('Minha conta')+`<div class="pad"><div class="box"><h3>Entrar</h3>${campo('mail','E-mail','type="email" autocomplete="email"')}${campo('senha','Senha (6 ou mais)','type="password" autocomplete="current-password"')}<button class="btn" data-a="entrar">Entrar</button><button class="btn line" data-a="criar">Criar conta</button><label class="check"><input type="checkbox" id="aceito"><span>Para criar conta: li e aceito os <a href="#/termos">Termos e a Privacidade</a>.</span></label></div><p class="meta">Só precisa de conta quem vai anunciar.</p></div>`;
  if(!eu)return barra('Seus dados')+`<div class="pad"><div class="box">${campo('nome','Seu nome ou da loja','maxlength="60"')}${campo('cidade','Cidade','maxlength="60"','Nova Mamoré')}${campo('fone','WhatsApp com DDD','type="tel" placeholder="(69) 9 0000-0000"')}<button class="btn" data-a="perfil">Salvar</button><button class="btn line" data-a="sair">Sair</button></div></div>`;
  const [an,peds,avs,nums,den,pergs]=await Promise.all([
    db('anuncios?select=*,contadores(visitas,cliques_whatsapp)&order=criado_em.desc&vendedor_id=eq.'+sessao.id),
    db('pedidos?select=id,itens,total,nome,fone,modo,endereco,situacao,criado_em&order=criado_em.desc&limit=30&vendedor_id=eq.'+sessao.id),
    db('avaliacoes?select=id,gostou,motivo,texto&order=criado_em.desc&limit=20&vendedor_id=eq.'+sessao.id),
    rpc('numeros_loja'),rpc('minhas_denuncias'),
    db('perguntas?select=id,pergunta,anuncio_id,anuncios!inner(titulo,vendedor_id)&resposta=eq.&anuncios.vendedor_id=eq.'+sessao.id)]);
  telas.meus=an;
  const c=a=>[].concat(a.contadores||[])[0]||{},soma=f=>an.reduce((t,a)=>t+(Number(c(a)[f])||0),0);
  const bt=(p,st,t,cl='')=>`<button class="btn ${cl}" data-a="pedidost" data-id="${p.id}" data-v="${st}">${t}</button>`;
  const ped=peds.map(p=>pedidoBox(p,p.nome,`<a class="btn line" target="_blank" rel="noopener" href="https://wa.me/${zap(p.fone)}">Chamar o cliente</a>`+(p.situacao==='novo'?bt(p,'aceito','Aceitar')+bt(p,'recusado','Recusar','red'):p.situacao==='aceito'&&p.modo==='Entrega'?bt(p,'saiu','Saiu para entrega'):''))).join('');
  const reclama=avs.filter(a=>!a.gostou);
  const nums4=[[an.filter(a=>dias(a)>0).length,'anúncios no ar'],[soma('visitas'),'vezes que abriram'],[soma('cliques_whatsapp'),'chamadas no WhatsApp'],[nums.seguidores,'seguidores']];
  const vezes=(n,um,varios)=>n+' '+(n===1?um:varios);
  const anuncio=a=>{const d=dias(a),op=[...a.tamanhos,...a.cores],f=[].concat(a.fotos||[])[0];
    return `<div class="box meu"><a class="topo" href="#/anuncio/${a.id}"><span class="mini">${f?`<img src="${esc(foto(f))}" alt="">`:(CATS[a.categoria]||CATS.produtos)[1]}</span><span><b>${esc(a.titulo)}</b><span class="meta">${a.vendido?'Vendido (fora do ar)':d>0?'No ar por mais '+vezes(d,'dia','dias'):'Vencido'}${a.em_falta?' · em falta':''}${a.estoque!=null?' · estoque: '+a.estoque:''}<br>👁 ${vezes(Number(c(a).visitas)||0,'visita','visitas')} · 💬 ${Number(c(a).cliques_whatsapp)||0} no WhatsApp</span></span></a>${a.estoque>0?`<button class="btn line" data-a="menos" data-id="${a.id}">Vendi 1 (−1 no estoque)</button>`:''}${op.length?'<div class="meta">Toque para marcar em falta:</div><div class="pills">'+op.map(o=>`<button class="pill${a.falta.includes(o)?' on':''}" data-a="opfalta" data-id="${a.id}" data-v="${esc(o)}">${esc(o)}${a.falta.includes(o)?' (em falta)':''}</button>`).join('')+'</div>':''}${a.tipo==='ofereco'&&!a.vendido?`<button class="btn" data-a="banner" data-id="${a.id}">🖼️ Criar banner</button>`:''}<div class="row tres"><a class="btn line" href="#/anunciar/${a.id}">Editar</a><button class="btn line" data-a="falta" data-id="${a.id}" data-v="${!a.em_falta}">${a.em_falta?'Tem de novo':'Em falta'}</button><button class="btn line" data-a="vendido" data-id="${a.id}" data-v="${!a.vendido}">${a.vendido?'Voltar a vender':'Vendido'}</button></div><div class="rodape"><button class="link" data-a="renovar" data-id="${a.id}">🔄 Renovar</button><button class="link perigo" data-a="apagar" data-id="${a.id}">Excluir</button></div></div>`};
  return barra('Minha loja')+`<div class="pad">${eu.situacao!=='ativo'?`<div class="box"><span class="tag red">Conta ${esc(eu.situacao)}</span></div>`:''}
  <div class="stats">${nums4.map(x=>`<div class="box"><b>${x[0]}</b><span class="meta">${x[1]}</span></div>`).join('')}</div>
  <p class="meta centro">${nums.acessos==null?'Você está entre os primeiros da Praça':vezes(nums.acessos,'pessoa','pessoas')+' na Praça'}</p>
  <div class="atalhos">${eu.situacao==='ativo'?'<a class="btn line" href="#/divulgar">📣 Divulgar</a>':''}<a class="btn line" href="#/loja/${sessao.id}">🏪 Ver minha loja</a>${an.some(a=>a.tipo==='ofereco')?'<button class="btn line" data-a="catalogo">📄 Catálogo (PDF)</button>':''}<a class="btn line" href="#/ajuda">💬 Ajuda</a></div>
  ${aj.planos?`<div class="box" style="margin-top:12px"><h3>Planos para vendedores</h3><p>Grátis: R$ 0<br>Plano vendedor: R$ ${Number(aj.plano_vendedor)} por mês<br>Plano loja: R$ ${Number(aj.plano_loja)} por mês</p><div class="meta">Valor fixo, sem comissão por venda.</div></div>`:''}
  ${ped?'<h2>Pedidos da minha loja</h2>'+ped:''}
  ${pergs.length?'<h2>Perguntas para responder</h2>'+pergs.map(p=>`<a class="box bloco" href="#/anuncio/${p.anuncio_id}"><b>${esc(p.pergunta)}</b><div class="meta">${esc(p.anuncios.titulo)} · toque para responder</div></a>`).join(''):''}
  ${den.length?'<h2>Denúncias recebidas</h2>'+den.map(d=>`<div class="box"><span class="tag red">${esc(d.motivo)}</span><p>${esc(d.texto)}<br><span class="meta">${esc(d.titulo||'')}</span></p><label for="df-${d.id}">Sua versão</label><textarea class="in" id="df-${d.id}" maxlength="500">${esc(d.defesa)}</textarea><button class="btn line" data-a="defender" data-id="${d.id}">Enviar defesa</button></div>`).join(''):''}
  ${reclama.length?'<h2>O que melhorar</h2>'+reclama.map(a=>`<div class="box"><b>${esc(a.motivo)}</b><p>${esc(a.texto)}</p></div>`).join(''):''}
  <h2>Meus anúncios</h2>${an.map(anuncio).join('')||'<div class="vazio">Você ainda não anunciou.</div><a class="btn" href="#/anunciar">Anunciar</a>'}
  <button class="btn red" data-a="sair">Sair da conta</button></div>`;
 },
 async anunciar(id){
  if(!eu){location.replace('#/conta');return ''}
  let a=novoAnuncio(eu.cidade);
  if(id){a=(await db('anuncios?select=*&id=eq.'+encodeURIComponent(id)+'&vendedor_id=eq.'+sessao.id))[0];if(!a){location.replace('#/conta');return ''}}
  telas.editando=a;
  return barra(id?'Editar anúncio':'Anunciar','#/conta')+formAnuncio(a);
 },
 async divulgar(id){
  if(!eu){location.replace('#/conta');return ''}
  const [an,peds]=await Promise.all([listarAnuncios('&vendedor_id=eq.'+sessao.id),db('divulgacoes?select=*,anuncios(titulo)&order=criado_em.desc&limit=20&vendedor_id=eq.'+sessao.id)]);
  const semana=peds.filter(p=>p.plano==='gratis'&&p.situacao!=='recusado'&&Date.now()-new Date(p.criado_em)<7*864e5);
  const usada=semana.length>=aj.gratis_semana?semana[semana.length-1]:null;
  const historico=peds.length?'<h2>Meus pedidos</h2>'+peds.map(p=>`<div class="box"><b>${esc(p.anuncios?.titulo)}</b><div class="meta">${{meu:'Nos meus grupos',ambos:'Meus grupos e Tá na Praça'}[p.destino]||'Grupos do Tá na Praça'} · ${quando(p.criado_em)}</div><span class="tag${p.situacao==='recusado'?' red':''}">${p.plano==='paga'&&!p.pago?'Falta pagar R$ '+Number(p.valor):SITUACOES[p.situacao]}</span></div>`).join(''):'';
  /* os grupos do último pedido já vêm preenchidos */
  const ult=peds.find(p=>p.destino!=='praca'),meus=ult?(ult.links?.length?ult.links:[ult.link]).filter(Boolean):[];
  let corpo;
  if(usada&&!aj.cobranca)corpo=`<div class="box">Você já pediu a divulgação grátis desta semana. O próximo pedido libera em ${Math.max(1,Math.ceil((new Date(usada.criado_em).getTime()+7*864e5-Date.now())/864e5))} dia(s).</div>`;
  else if(!an.length)corpo='<div class="vazio">Primeiro publique um anúncio.</div><a class="btn" href="#/anunciar">Anunciar</a>';
  else corpo=`<p>${usada?'Você já usou a grátis desta semana.':'A equipe divulga um anúncio seu sem pagar nada, '+aj.gratis_semana+' vez(es) por semana.'}</p><label for="danuncio">Qual anúncio?</label><select class="in" id="danuncio">${an.map(a=>`<option value="${a.id}"${a.id===id?' selected':''}>${esc(a.titulo)}</option>`).join('')}</select>
  <p><b>Onde divulgar?</b> Pode marcar os dois.</p><label class="check"><input type="checkbox" id="dpraca" checked><span>Nos grupos do Tá na Praça</span></label><label class="check"><input type="checkbox" id="dmeu"${meus.length?' checked':''}><span>Nos meus grupos (coloco o link)</span></label>
  <div id="dmeus"${meus.length?'':' hidden'}>${[0,1,2].map(n=>campo('dlink'+n,'Link do grupo '+(n+1)+(n?' (opcional)':''),'type="url" inputmode="url" placeholder="https://chat.whatsapp.com/..."',meus[n]||'')).join('')}<p class="meta">A equipe pede para entrar no grupo e só posta se o administrador aceitar.</p></div>${usada?'':'<button class="btn" data-a="pedir">Pedir divulgação grátis</button>'}${aj.cobranca?`<button class="btn line" data-a="pedir" data-v="paga">Divulgação paga: R$ ${Number(aj.preco)}</button>${aj.pix?`<p class="meta">Pix: ${esc(aj.pix)}. Entra na fila depois que a equipe confirmar.</p>`:''}`:''}`;
  return barra('Divulgação grátis','#/conta')+`<div class="pad">${corpo}${historico}</div>`;
 },
});
Object.assign(acoes,{
 async publicar(){
  const a=telas.editando,estoque=val('estoque'),oferta=$('#oferta').checked;
  const d={tipo:val('tipo'),categoria:val('categoria'),titulo:val('titulo'),preco:val('preco')||'A combinar',descricao:val('descricao'),local:val('local')||'Nova Mamoré',
    oferta_dia:oferta?hoje():null,preco_oferta:oferta?val('poferta'):'',tamanhos:lista(val('tamanhos')),cores:lista(val('cores')),estoque:estoque===''?null:Math.max(0,parseInt(estoque,10)||0),prazo:val('prazo'),entrega_onde:val('onde'),entrega_obs:val('obs')};
  if(oferta&&(!d.preco_oferta||val('preco')===''))return toast('Para a oferta, escreva o preço normal e o preço da oferta.');
  if(d.titulo.length<4)return toast('O título precisa de 4 letras ou mais.');
  if(d.descricao.length<5)return toast('Escreva uma descrição.');
  const arqs=[...$('#arqs').files];
  if(arqs.length>3)return toast('Escolha no máximo 3 fotos.');
  const novas=[];
  try{
    for(const f of arqs){const p=sessao.id+'/'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)+'.jpg';await chamar('/storage/v1/object/fotos/'+p,{method:'POST',body:await reduzir(f),headers:{'Content-Type':'image/jpeg'}});novas.push(p)}
    if(novas.length)d.fotos=novas;
    if(a.id){await mudar(a.id,d);if(novas.length)await apagarFotos(a.fotos)}else await db('anuncios',{method:'POST',body:porVendedor?{...d,vendedor_id:porVendedor.id}:d});
  }catch(e){await apagarFotos(novas);throw e}
  if(PAINEL){toast(a.id?'Anúncio salvo.':'Anúncio publicado.');porVendedor=null;telas.anEd=null;return mostrar()}
  if(a.id){toast('Anúncio salvo.');location.hash='#/conta';return}
  toast('Anúncio publicado! Que tal pedir a divulgação grátis?');location.hash='#/divulgar';
 },
 async vendido(el){await mudar(el.dataset.id,{vendido:el.dataset.v==='true'});mostrar()},
 async menos(el){const a=telas.meus.find(x=>x.id===el.dataset.id);await mudar(a.id,{estoque:Math.max(0,a.estoque-1)});mostrar()},
 async opfalta(el){const a=telas.meus.find(x=>x.id===el.dataset.id),o=el.dataset.v;await mudar(a.id,{falta:a.falta.includes(o)?a.falta.filter(x=>x!==o):[...a.falta,o]});mostrar()},
 async pedidost(el){await db('pedidos?id=eq.'+el.dataset.id,{method:'PATCH',body:{situacao:el.dataset.v}});mostrar()},
 async defender(el){await rpc('defender',{p_id:el.dataset.id,p_texto:val('df-'+el.dataset.id)});toast('Defesa enviada.')},
 async pedir(el){
  const meu=$('#dmeu').checked,praca=$('#dpraca').checked,links=meu?[0,1,2].map(n=>val('dlink'+n).trim()).filter(Boolean):[];
  if(!meu&&!praca)return toast('Marque onde quer divulgar.');
  if(meu&&(!links.length||links.some(l=>!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_?=&.\/-]+$/.test(l))))return toast('Cole o link do grupo (começa com https://chat.whatsapp.com/).');
  await db('divulgacoes',{method:'POST',body:{anuncio_id:val('danuncio'),destino:meu&&praca?'ambos':meu?'meu':'praca',link:links[0]||'',links,plano:el.dataset.v||'gratis'}});
  toast('Pedido enviado. A equipe vai divulgar.');mostrar();
 }
});

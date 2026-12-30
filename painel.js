'use strict';
/* painel da equipe */
const vazio='<div class="meta">Nada por aqui ainda.</div>';
const um=a=>[].concat(a.contadores||[])[0]||{},soma=(l,f)=>l.reduce((t,x)=>t+(Number(f(x))||0),0);
const chamarZap=(f,t)=>`<a class="btn line" target="_blank" rel="noopener" href="https://wa.me/${zap(f)}">${t}</a>`;
/* dias no horário daqui, para a agenda */
const diaDe=d=>new Date(d).toLocaleDateString('sv-SE',{timeZone:'America/Porto_Velho'});
const nomeDia=n=>{if(n<2)return n?'Amanhã':'Hoje';return new Date(Date.now()+n*864e5).toLocaleDateString('pt-BR',{timeZone:'America/Porto_Velho',weekday:'long',day:'2-digit',month:'2-digit'}).replace(/^./,c=>c.toUpperCase())};
const gruposDe=(d,grupos)=>grupos.filter(g=>g.categoria==='todas'||g.categoria===d.anuncios?.categoria);
/* grupos do próprio vendedor no pedido */
const meusDe=d=>d.destino==='praca'?[]:(d.links?.length?d.links:[d.link]).filter(Boolean);
/* cada pedido vai para o primeiro dia com vaga: respeita o máximo de posts de cada grupo e um post por vendedor por dia */
function agendar(fila,postados,grupos){
  const dias=[];
  const dia=n=>dias[n]||(dias[n]={uso:{},vend:new Set(),itens:[]});
  const alvos=d=>[...meusDe(d).map(l=>[l,2]),...(d.destino==='meu'?[]:gruposDe(d,grupos).map(g=>[g.id,g.max_por_dia]))];
  const ocupar=(x,d)=>{for(const [k] of alvos(d))x.uso[k]=(x.uso[k]||0)+1;x.vend.add(d.vendedor_id)};
  for(const d of postados)ocupar(dia(0),d);
  for(const d of fila){
    let n=0;
    while(dia(n).vend.has(d.vendedor_id)||alvos(d).some(([k,max])=>(dia(n).uso[k]||0)>=max))n++;
    ocupar(dia(n),d);dia(n).itens.push(d);
  }
  return dias;
}
const notificar=async id=>{try{const r=await avisar({tipo:'aviso',id});toast('Aviso enviado para '+r.enviados+' celular(es).')}catch(e){toast('Salvo, mas a notificação não saiu.')}};
 const alvosDe=(d,grupos)=>[...meusDe(d).map((link,i,l)=>({id:i?'meu'+(i+1):'meu',nome:'Grupo do vendedor'+(l.length>1?' '+(i+1):''),link})),...(d.destino==='meu'?[]:gruposDe(d,grupos))];
/* com todos os grupos marcados, o pedido é concluído; a tela não pula de lugar */
async function salvarGrupos(d,feitos){
  const todos=alvosDe(d,telas.grupos),fim=todos.every(x=>feitos.includes(x.id));
  await db('divulgacoes?id=eq.'+d.id,{method:'PATCH',body:fim?{grupos_postados:feitos,situacao:'postado'}:{grupos_postados:feitos}});
  d.grupos_postados=feitos;
  if(fim){toast('Postado em todos os grupos. Pedido concluído!');return mostrar()}
  for(const b of document.querySelectorAll(`[data-a="nogrupo"][data-id="${d.id}"]`)){
    const ok=feitos.includes(b.dataset.g),g=todos.find(x=>x.id===b.dataset.g);
    b.textContent=(ok?'✅ Já postado: ':'⬜ Falta: ')+g.nome;b.classList.toggle('line',!ok);b.setAttribute('aria-pressed',ok);
  }
}
function perguntarGrupos(id){
  const d=telas.pedidosDivu?.find(x=>x.id===id);if(!d)return;
  const falta=alvosDe(d,telas.grupos).filter(g=>!(d.grupos_postados||[]).includes(g.id));
  if(!falta.length)return;
  document.body.insertAdjacentHTML('beforeend',`<div id="arte" role="dialog" aria-label="Marcar grupos"><div class="box"><h3>Em quais grupos você enviou?</h3>${falta.map(g=>`<label class="check"><input type="checkbox" value="${esc(g.id)}"><span>${esc(g.nome)}</span></label>`).join('')}<button class="btn" data-a="salvargrupos" data-id="${id}">Salvar marcação</button><button class="btn line" data-a="artefechar">Ainda não enviei</button></div></div>`);
}
telas.equipe=async function(){
  /* o painel só abre dentro do aplicativo do dono, nunca pelo navegador */
  if(!noApp())return `<div class="bar"><h1>Tá na Praça</h1></div><div class="vazio">Esta área só abre pelo aplicativo da equipe.<a class="btn" href="./">Ir para a Praça</a></div>`;
  if(!sessao)return `<div class="bar"><h1>Painel da equipe</h1></div><div class="pad"><div class="box"><h3>Entrar</h3>${campo('mail','E-mail','type="email" autocomplete="email"')}${campo('senha','Senha','type="password" autocomplete="current-password"')}<button class="btn" data-a="entrar">Entrar</button></div></div>`;
  if(!equipe)return `<div class="bar"><h1>Painel da equipe</h1></div><div class="vazio">Esta conta não tem acesso ao painel.<button class="btn" data-a="sair">Sair</button><a class="btn line" href="./">Ir para a Praça</a></div>`;
  const dono=papel==='dono',titulo=dono?'Painel do dono':'Atendente';
  if(porVendedor){telas.editando=telas.anEd||novoAnuncio(porVendedor.cidade);return `<div class="bar"><h1>${titulo}</h1></div><div class="pad"><button class="btn line" data-a="voltarpainel">‹ Voltar</button><p><b>${telas.anEd?'Editando anúncio de':'Anunciando por'} ${esc(porVendedor.nome)}</b>. Só publique com o preço que o vendedor mandou.</p></div>${formAnuncio(telas.editando)}`}
  const [av,den,vend,an,ac,recentes,grupos,msgs,avals]=await Promise.all([listarAvisos(),db('denuncias?select=*,anuncios(id,titulo),vendedores(nome,whatsapp,situacao)&order=criado_em.desc&limit=50'),db('vendedores?select=*&order=criado_em.desc'),db('anuncios?select=*,contadores(visitas,cliques_whatsapp)&order=criado_em.desc&limit=500'),db('pessoas?select=ultimo&limit=100000'),db('divulgacoes?select=*,anuncios(id,titulo,preco,preco_oferta,oferta_dia,descricao,categoria,fotos),vendedores(nome,whatsapp)&order=criado_em.desc&limit=300'),db('grupos?select=*&order=nome.asc'),db('mensagens?select=*&order=criado_em.desc&limit=300'),db('avaliacoes?select=id,gostou,motivo,texto,criado_em,vendedores(nome,whatsapp)&order=criado_em.desc&limit=100')]);
  const divs=[...recentes].reverse();
  telas.vendedores=vend;telas.todos=an;
  const fila=divs.filter(d=>d.situacao==='pendente'&&(d.plano==='gratis'||d.pago));
  const conversas=new Map();for(const m of [...msgs].reverse())conversas.set(m.conversa,[...(conversas.get(m.conversa)||[]),m]);
  const semResposta=[...conversas.values()].filter(l=>!l[l.length-1].da_equipe).length;
  const abertas=den.filter(d=>d.situacao==='nova'||d.situacao==='analisando').length;
  const n=q=>q?' ('+q+')':'',abas=[['inicio','Resumo'],['divu','Divulgar'+n(fila.length)],['pags','Pedidos'],['chat','Chat'+n(semResposta)],['den','Denúncias'+n(abertas)],['ava','Avaliações'],['vend','Vendedores'],['anun','Anúncios'],['avis','Avisos'],['grup','Grupos'],...(dono?[['ajus','Ajustes'],['atend','Atendentes']]:[])];
  const situacao=(id,v,t,c='line')=>dono?`<button class="btn ${c}" data-a="situacao" data-id="${id}" data-v="${v}">${t}</button>`:'';
  let h='';
  if(aba==='inicio'){
    const hojeFila=agendar(fila,divs.filter(d=>d.situacao==='postado'&&d.postado_em&&diaDe(d.postado_em)===hoje()),grupos)[0]?.itens.length||0;
    const fazer=[['divu',hojeFila,'📣','divulgação para postar','divulgações para postar'],['pags',divs.filter(d=>d.situacao==='pendente'&&d.plano==='paga'&&!d.pago).length,'💰','pagamento para conferir','pagamentos para conferir'],['chat',semResposta,'💬','conversa sem resposta','conversas sem resposta'],['den',abertas,'🚩','denúncia aberta','denúncias abertas']].filter(x=>x[1]);
    h='<div class="box fazer"><h3>Para fazer hoje</h3>'+(fazer.map(([k,q,i,um1,varios])=>`<button class="tarefa" data-a="aba" data-id="${k}"><span>${i} <b>${q}</b> ${q===1?um1:varios}</span><span>›</span></button>`).join('')||'<p class="meta">✅ Tudo em dia.</p>')+'</div><div class="stats tres">'+[[vend.length,'vendedores'],[an.filter(a=>dias(a)>0).length,'anúncios no ar'],[ac.length,'pessoas que entraram'],[ac.filter(x=>x.ultimo===hoje()).length,'pessoas hoje'],[soma(an,a=>um(a).cliques_whatsapp),'toques no WhatsApp']].map(x=>`<div class="box"><b>${x[0]}</b><span class="meta">${x[1]}</span></div>`).join('')+'</div>'+(()=>{const t=an.filter(a=>um(a).cliques_whatsapp>0).sort((a,b)=>um(b).cliques_whatsapp-um(a).cliques_whatsapp).slice(0,5);return '<div class="box"><h3>Anúncios que mais chamaram</h3>'+(t.map(a=>`<p>${esc(a.titulo)}: <b>${um(a).cliques_whatsapp}</b></p>`).join('')||vazio)+'</div>'})()+'<button class="btn" data-a="ofertasagora">🔔 Avisar as ofertas de hoje agora</button><p class="meta">Uma vez por dia. Se não tocar, o aviso sai sozinho ao meio-dia.</p>';
  }
  const cartaoDivu=d=>{const a=d.anuncios||{},link=new URL('./#/anuncio/'+a.id,location.href).href,texto=a.titulo+' - '+precoAtual(a)+'\n'+a.descricao+'\nVeja no Tá na Praça: '+link,feitos=d.grupos_postados||[];
    const alvos=alvosDe(d,grupos),varios=alvos.length>0;
    const linha=g=>{const ok=feitos.includes(g.id);return `<button class="btn${ok?'':' line'}" data-a="nogrupo" data-id="${d.id}" data-g="${esc(g.id)}" aria-pressed="${ok}">${ok?'✅ Já postado: ':'⬜ Falta: '}${esc(g.nome)}</button>${g.link?`<a class="link" style="display:block;text-align:center;margin:-2px 0 10px" target="_blank" rel="noopener" href="${esc(g.link)}">Abrir este grupo</a>`:''}`};
    return `<div class="box"><span class="tag">${d.plano==='paga'?'Paga':'Grátis'}</span><span class="tag">${esc(CATS[a.categoria]?.[0])}</span><h3>${esc(a.titulo)}</h3><div class="meta">${esc(d.vendedores?.nome)} · pedido em ${quando(d.criado_em)}</div>${botaoEnviar(a,texto,'btn wa',varios?'Enviar para os grupos':'Enviar no WhatsApp',varios?d.id:'')}${varios?'<p><b>Grupos</b> (toque para marcar):</p>'+alvos.map(linha).join('')+`<button class="btn" data-a="marcartodos" data-id="${d.id}">Marcar todos e concluir</button>`:`<p>Nenhum grupo cadastrado para esta categoria.</p><button class="btn line" data-a="aba" data-id="grup">Cadastrar grupo</button><button class="btn" data-a="marcar" data-id="${d.id}" data-v="postado">Marcar pedido como postado</button>`}<button class="btn line" data-a="banner" data-id="${a.id}"${varios?` data-div="${d.id}"`:''}>🖼️ Criar banner</button><button class="btn red" data-a="marcar" data-id="${d.id}" data-v="recusado">Não deu para postar</button>${chamarZap(d.vendedores?.whatsapp,'Falar com o vendedor')}</div>`};
  telas.pedidosDivu=divs;telas.grupos=grupos;
  if(aba==='divu'){
    const agenda=agendar(fila,divs.filter(d=>d.situacao==='postado'&&d.postado_em&&diaDe(d.postado_em)===hoje()),grupos);
    h=fila.length?'<p class="meta">A agenda se ajusta sozinha: respeita o máximo de posts por dia de cada grupo e um post por vendedor por dia.</p>'+agenda.map((x,n)=>x.itens.length?`<h2>${nomeDia(n)} (${x.itens.length})</h2>`+x.itens.map(cartaoDivu).join(''):n===0?'<h2>Hoje</h2><p class="meta">Nada mais para postar hoje.</p>':'').join(''):vazio;
  }
  if(aba==='pags')h=[...divs].reverse().map(d=>`<div class="box"><b>${esc(d.anuncios?.titulo)}</b><div class="meta">${esc(d.vendedores?.nome)} · ${d.plano==='paga'?'Paga R$ '+Number(d.valor):'Grátis'} · ${d.plano==='paga'&&!d.pago?'aguardando pagamento':SITUACOES[d.situacao]}</div>${d.grupos_postados?.length?`<p>Postado em: ${alvosDe(d,grupos).filter(g=>d.grupos_postados.includes(g.id)).map(g=>esc(g.nome)).join(', ')}</p>`:''}${d.plano==='paga'&&!d.pago?`<button class="btn" data-a="pago" data-id="${d.id}">Confirmar pagamento</button>`:''}${d.situacao!=='pendente'?`<button class="btn line" data-a="marcar" data-id="${d.id}" data-v="pendente">Desfazer (voltar para a fila)</button>`:''}<button class="btn red" data-a="tirarpedido" data-id="${d.id}">Remover pedido</button></div>`).join('')||vazio;
  if(aba==='chat')h=[...conversas].reverse().map(([c,l])=>`<div class="box">${l.map(m=>`<div class="msg${m.da_equipe?' eu':''}">${esc(m.texto)}<div class="meta">${quando(m.criado_em)}</div></div>`).join('')}${l.find(m=>m.fone)?chamarZap(l.find(m=>m.fone).fone,'Chamar no WhatsApp'):''}<label for="t-${c}">Resposta</label><textarea class="in" id="t-${c}" maxlength="500"></textarea><button class="btn" data-a="replica" data-id="${c}">Responder</button></div>`).join('')||vazio;
  if(aba==='grup')h=`<div class="box"><h3>Adicionar grupo</h3>${campo('gnome','Nome do grupo','maxlength="60"')}<label for="gcat">Categoria</label><select class="in" id="gcat"><option value="todas">Todas</option>${Object.entries(CATS).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('')}</select>${campo('glink','Link do grupo (opcional)','type="url" placeholder="https://chat.whatsapp.com/..."')}${campo('gmax','Máximo de posts por dia','type="number" min="1" max="20"','2')}${dono?'':'<label class="check"><input type="checkbox" id="gregiao"><span>Confirmo que é um grupo da nossa região.</span></label>'}<button class="btn" data-a="grupo">Adicionar</button></div>`+grupos.map(g=>`<div class="box"><b>${esc(g.nome)}</b><div class="meta">${g.categoria==='todas'?'Todas as categorias':esc(CATS[g.categoria][0])} · até ${g.max_por_dia} post(s) por dia</div>${g.link?`<a class="btn line" target="_blank" rel="noopener" href="${esc(g.link)}">Abrir grupo</a>`:''}<button class="btn red" data-a="tirargrupo" data-id="${g.id}">Remover</button></div>`).join('');
  if(aba==='vend')h=vend.map(v=>`<div class="box"><b>${esc(v.nome)}</b> ${v.situacao!=='ativo'?`<span class="tag red">${esc(v.situacao)}</span>`:''}<div class="meta">${esc(v.cidade)} · ${esc(v.whatsapp)}</div>${chamarZap(v.whatsapp,'Chamar no WhatsApp')}${v.situacao==='ativo'?`<button class="btn line" data-a="pelovendedor" data-id="${v.id}">Anunciar pelo vendedor</button>`+situacao(v.id,'suspenso','Suspender','red'):situacao(v.id,'ativo','Liberar')}</div>`).join('')||vazio;
  if(aba==='ava')h=avals.map(v=>`<div class="box"><span class="tag${v.gostou?'':' red'}">${v.gostou?'👍 Gostou':'👎 Não gostou'}</span>${v.motivo?`<span class="tag">${esc(v.motivo)}</span>`:''}<h3>${esc(v.vendedores?.nome)}</h3>${v.texto?`<p>${esc(v.texto)}</p>`:''}<div class="meta">${quando(v.criado_em)}</div>${v.gostou?'':chamarZap(v.vendedores?.whatsapp,'Falar com o vendedor')}</div>`).join('')||vazio;
  if(aba==='anun')h=an.map(a=>`<div class="box"><b>${esc(a.titulo)}</b><div class="meta">${esc(a.preco)} · ${Number(um(a).visitas)||0} visita(s) · ${dias(a)>0?'no ar':'vencido'}</div><button class="btn" data-a="editaranuncio" data-id="${a.id}">✏️ Editar</button><div class="row"><a class="btn line" href="./#/anuncio/${a.id}">Ver</a><button class="btn red" data-a="remover" data-id="${a.id}">Remover</button></div></div>`).join('')||vazio;
  telas.avisos=av;
  const ed=aba==='avis'&&av.find(a=>a.id===telas.avisoEd)||null;
  if(aba==='avis'){
    const local=d=>{const x=new Date(d);return new Date(x-x.getTimezoneOffset()*6e4).toISOString().slice(0,16)};
    h=`<div class="box"><h3>${ed?'Alterar aviso':'Novo aviso'}</h3><label for="atipo">Tipo</label><select class="in" id="atipo">${TIPOS_AVISO.map(t=>`<option${ed?.tipo===t?' selected':''}>${t}</option>`).join('')}</select>${campo('atit','Título','maxlength="80"',ed?.titulo)}${campo('aquando','Dia e hora','type="datetime-local"',ed?local(ed.quando):'')}<label for="adet">Detalhes</label><textarea class="in" id="adet" maxlength="500">${esc(ed?.detalhes)}</textarea><label for="afoto">Foto (opcional)${ed?.foto?' — escolher outra troca a atual':''}</label><input class="in" id="afoto" type="file" accept="image/*">${ed?'<label class="check"><input type="checkbox" id="anotif" checked><span>Avisar as pessoas da mudança no celular.</span></label>':''}<button class="btn" data-a="aviso">${ed?'Salvar alteração':'Publicar aviso'}</button>${ed?'<button class="btn line" data-a="largaraviso">Desistir da alteração</button>':''}</div>`+av.map(a=>avisoBox(a,true)+`<button class="btn line" style="margin:-4px 0 16px" data-a="editaraviso" data-id="${a.id}">✏️ Alterar este aviso</button>`).join('');
  }
  if(aba==='den'){
    const links=await Promise.all(den.map(d=>d.prova?chamar('/storage/v1/object/sign/provas/'+d.prova,{method:'POST',body:{expiresIn:3600}}).then(r=>URL_BASE+'/storage/v1'+r.signedURL).catch(()=>''):''));
    h=den.map((d,i)=>`<div class="box"><span class="tag red">${esc(d.motivo)}</span><span class="tag">${d.situacao==='falsa'?'Julgada falsa':d.situacao==='procedente'?'Confirmada':'Aberta'}</span><h3>${esc(d.vendedores?.nome)} (${esc(d.vendedores?.situacao)})</h3><p>${esc(d.texto)}<br>Anúncio: ${esc(d.anuncios?.titulo||'removido')}<br>Quem denunciou: ${esc(d.contato)}</p>${links[i]?`<img class="fa" src="${esc(links[i])}" alt="Prova">`:''}<p><b>Defesa:</b> ${esc(d.defesa||'ainda não enviada')}</p>${chamarZap(d.vendedores?.whatsapp,'Falar com o vendedor')}${d.vendedores?.situacao==='ativo'&&d.situacao==='nova'?situacao(d.vendedor_id,'oculto','Esconder anúncios enquanto analisa'):''}${d.anuncios?`<button class="btn red" data-a="remover" data-id="${d.anuncios.id}">Remover anúncio</button>`:''}${dono&&d.situacao!=='falsa'&&d.situacao!=='procedente'?`<button class="btn line" data-a="julgar" data-id="${d.id}" data-v="falsa">Inocente: liberar</button><button class="btn red" data-a="julgar" data-id="${d.id}" data-v="procedente">Culpado: banir</button>`:''}</div>`).join('')||vazio;
    telas.den=den;
  }
  if(aba==='ajus'&&dono){const n=(id,r,v)=>campo(id,r,'type="number" min="0" inputmode="decimal"',v),ck=(id,r,v)=>`<label class="check"><input type="checkbox" id="${id}"${v?' checked':''}><span>${r}</span></label>`;
    h=`<div class="box">${ck('jcob','Cobrar divulgação paga',aj.cobranca)}${n('jpreco','Preço da divulgação paga (R$)',aj.preco)}${campo('jpix','Sua chave Pix','maxlength="60"',aj.pix)}${n('jgratis','Divulgações grátis por semana (1 a 7)',aj.gratis_semana)}${ck('jplan','Mostrar planos mensais ao vendedor',aj.planos)}${n('jpv','Plano vendedor (R$/mês)',aj.plano_vendedor)}${n('jpl','Plano loja (R$/mês)',aj.plano_loja)}${n('jlim','Denúncias de golpe para suspender',aj.limite_golpes)}${n('jmin','Mostrar acessos ao vendedor a partir de',aj.min_acessos)}${campo('jsup','WhatsApp de suporte (com DDD)','type="tel"',aj.suporte)}${campo('jcanal','Link do canal no WhatsApp','type="url"',aj.canal)}<button class="btn" data-a="ajustar">Salvar ajustes</button></div>`}
  if(aba==='atend'&&dono){const l=await rpc('listar_equipe');h=`<div class="box"><h3>Novo atendente</h3><p>A pessoa primeiro cria a conta na Praça (Minha loja → Criar conta). Depois escreva o e-mail dela aqui.</p>${campo('atmail','E-mail','type="email"')}<button class="btn" data-a="atadd">Liberar acesso</button></div>`+l.map(e=>`<div class="box"><b>${esc(e.email)}</b><div class="meta">${e.papel}</div>${e.papel==='atendente'?`<button class="btn red" data-a="atdel" data-id="${e.user_id}">Remover acesso</button>`:''}</div>`).join('')}
  return `<div class="bar"><h1>${titulo}</h1></div><div class="pad"><div class="pills todas">${abas.map(([k,n])=>`<button class="pill${aba===k?' on':''}" data-a="aba" data-id="${k}">${n}</button>`).join('')}</div>${h}<button class="btn line" data-a="recarregar">Atualizar</button><button class="btn line" data-a="sair">Sair</button></div>`;
};
Object.assign(acoes,{
 async cancelar(el){await db('avisos?id=eq.'+el.dataset.id,{method:'PATCH',body:{cancelado:el.dataset.v==='true'}});await notificar(el.dataset.id);mostrar()},
 aba(el){aba=el.dataset.id;telas.avisoEd=null;mostrar()},
 editaraviso(el){telas.avisoEd=el.dataset.id;mostrar()},
 largaraviso(){telas.avisoEd=null;mostrar()},
 voltarpainel(){porVendedor=null;telas.anEd=null;mostrar()},
 editaranuncio(el){const a=telas.todos.find(x=>x.id===el.dataset.id);telas.anEd=a;porVendedor=telas.vendedores.find(v=>v.id===a.vendedor_id)||{id:a.vendedor_id,nome:'vendedor',cidade:a.local};mostrar()},
 pelovendedor(el){telas.anEd=null;porVendedor=telas.vendedores.find(v=>v.id===el.dataset.id);mostrar()},
 async situacao(el){if(!confirm(el.dataset.v==='ativo'?'Liberar este vendedor?':el.dataset.v==='oculto'?'Esconder os anúncios deste vendedor enquanto analisa?':'Suspender este vendedor? Os anúncios dele saem do ar.'))return;await rpc('mudar_situacao',{p_vendedor:el.dataset.id,p_situacao:el.dataset.v});mostrar()},
 async julgar(el){
  const d=telas.den.find(x=>x.id===el.dataset.id),falsa=el.dataset.v==='falsa';
  if(!confirm(falsa?'Julgar falsa e liberar o vendedor?':'Confirmar a denúncia e banir o vendedor?'))return;
  await db('denuncias?id=eq.'+d.id,{method:'PATCH',body:{situacao:el.dataset.v}});
  await rpc('mudar_situacao',{p_vendedor:d.vendedor_id,p_situacao:falsa?'ativo':'banido'});mostrar();
 },
 async tirarpedido(el){if(!confirm('Remover este pedido de divulgação?'))return;await db('divulgacoes?id=eq.'+el.dataset.id,{method:'DELETE'});mostrar()},
 async ofertasagora(){if(!confirm('Mandar agora o aviso das ofertas para todo mundo?'))return;const r=await avisar({tipo:'ofertas'});toast('Aviso enviado para '+r.enviados+' celular(es).')},
 async marcar(el){const body={situacao:el.dataset.v};if(el.dataset.v==='pendente')body.grupos_postados=[];await db('divulgacoes?id=eq.'+el.dataset.id,{method:'PATCH',body});mostrar()},
 async nogrupo(el){
  const d=telas.pedidosDivu.find(x=>x.id===el.dataset.id),g=el.dataset.g,antes=d.grupos_postados||[];
  await salvarGrupos(d,antes.includes(g)?antes.filter(x=>x!==g):[...antes,g]);
 },
 async marcartodos(el){
  const d=telas.pedidosDivu.find(x=>x.id===el.dataset.id);
  if(!confirm('Já postou em todos os grupos?'))return;
  await salvarGrupos(d,alvosDe(d,telas.grupos).map(x=>x.id));
 },
 async salvargrupos(el){
  const d=telas.pedidosDivu.find(x=>x.id===el.dataset.id),novos=[...document.querySelectorAll('#arte input:checked')].map(x=>x.value);
  fecharArte();
  if(novos.length)await salvarGrupos(d,[...new Set([...(d.grupos_postados||[]),...novos])]);
 },
 async pago(el){if(!confirm('O Pix caiu na conta?'))return;await db('divulgacoes?id=eq.'+el.dataset.id,{method:'PATCH',body:{pago:true}});mostrar()},
 async replica(el){const t=val('t-'+el.dataset.id);if(!t)return toast('Escreva a resposta.');await db('mensagens',{method:'POST',body:{conversa:el.dataset.id,da_equipe:true,texto:t}});mostrar()},
 async grupo(){
  const link=val('glink');
  if($('#gregiao')&&!$('#gregiao').checked)return toast('Confirme que o grupo é da região.');
  if(val('gnome').length<2)return toast('Escreva o nome do grupo.');
  if(link&&!link.startsWith('https://chat.whatsapp.com/'))return toast('O link precisa começar com https://chat.whatsapp.com/');
  await db('grupos',{method:'POST',body:{nome:val('gnome'),link,categoria:val('gcat'),max_por_dia:Math.min(20,Math.max(1,parseInt(val('gmax'),10)||2))}});mostrar();
 },
 async tirargrupo(el){if(!confirm('Remover este grupo?'))return;await db('grupos?id=eq.'+el.dataset.id,{method:'DELETE'});mostrar()},
 async ajustar(){
  const n=(i,d)=>{const x=parseFloat(val(i).replace(',','.'));return Number.isFinite(x)&&x>=0?x:d};
  await db('ajustes?id=eq.1',{method:'PATCH',body:{cobranca:$('#jcob').checked,preco:n('jpreco',30),pix:val('jpix'),gratis_semana:Math.min(7,Math.max(1,Math.round(n('jgratis',1)))),planos:$('#jplan').checked,plano_vendedor:n('jpv',25),plano_loja:n('jpl',60),limite_golpes:Math.min(20,Math.max(1,Math.round(n('jlim',3)))),min_acessos:Math.round(n('jmin',100)),suporte:digitos(val('jsup')),canal:val('jcanal')}});
  toast('Ajustes salvos.');mostrar();
 },
 async atadd(){if(!val('atmail'))return toast('Escreva o e-mail.');await rpc('adicionar_atendente',{p_email:val('atmail')});toast('Acesso liberado.');mostrar()},
 async atdel(el){if(!confirm('Remover o acesso?'))return;await rpc('remover_atendente',{p_id:el.dataset.id});mostrar()},
 async aviso(){
  if(val('atit').length<3||!val('aquando'))return toast('Preencha o título, o dia e a hora.');
  const f=$('#afoto').files[0];let p='';
  if(f){p=sessao.id+'/'+Date.now().toString(36)+'.jpg';await chamar('/storage/v1/object/fotos/'+p,{method:'POST',body:await reduzir(f),headers:{'Content-Type':'image/jpeg'}})}
  const dados={tipo:val('atipo'),titulo:val('atit'),detalhes:val('adet'),quando:new Date(val('aquando')).toISOString()};
  if(p)dados.foto=p;
  const id=telas.avisoEd;
  if(id){
    const avisa=$('#anotif').checked,velha=telas.avisos.find(a=>a.id===id)?.foto;
    await db('avisos?id=eq.'+id,{method:'PATCH',body:dados});
    if(p&&velha)await apagarFotos([velha]);
    telas.avisoEd=null;
    if(avisa)await notificar(id);else toast('Aviso alterado.');
    return mostrar();
  }
  const novo=crypto.randomUUID?crypto.randomUUID():uid();
  await db('avisos',{method:'POST',body:{id:novo,...dados}});
  await notificar(novo);mostrar();
 }
});
addEventListener('hashchange',mostrar);
if(!PAINEL&&pega('entrou')!==hoje()){rpc('acessar',{p_aparelho:fixo('ap')}).then(()=>poe('entrou',hoje())).catch(()=>{})}
mostrar();

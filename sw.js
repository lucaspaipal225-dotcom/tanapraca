/* só recebe os avisos; não guarda páginas */
self.addEventListener('push',e=>{
  let m={titulo:'Tá na Praça',texto:'',url:'./'};try{m=e.data.json()}catch(x){}
  e.waitUntil(self.registration.showNotification(m.titulo,{body:m.texto,icon:'icone-192.png',badge:'icone-192.png',data:m.url}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window'}).then(l=>{const c=l.find(x=>x.url.startsWith(self.registration.scope)&&!x.url.includes('painel'));return c?c.focus():clients.openWindow(e.notification.data||'./')}));
});

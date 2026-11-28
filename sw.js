/* =========================================
   Service worker: guarda os ficheiros para a app abrir sem internet.
   Em cada atualização sobe a VERSAO (e o "?v=" no index.html).
   ========================================= */

var VERSAO = "lembretes-v24";

var FICHEIROS = [
  "./",
  "index.html",
  "style.css?v=24",
  "app.js?v=24",
  "manifest.json",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png"
];

// Instalar: guardar os ficheiros
self.addEventListener("install", function (evento) {
  evento.waitUntil(
    caches.open(VERSAO).then(function (cache) {
      return cache.addAll(FICHEIROS);
    })
  );
  self.skipWaiting();
});

// Ativar: apagar as versões antigas
self.addEventListener("activate", function (evento) {
  evento.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.map(function (nome) {
        if (nome !== VERSAO) {
          return caches.delete(nome);
        }
      }));
    })
  );
  self.clients.claim();
});

// Pedidos: primeiro a internet (para ter sempre a versão nova);
// sem internet, usa a cópia guardada.
self.addEventListener("fetch", function (evento) {
  if (evento.request.method !== "GET") {
    return;
  }
  evento.respondWith(
    fetch(evento.request).then(function (resposta) {
      var copia = resposta.clone();
      caches.open(VERSAO).then(function (cache) {
        cache.put(evento.request, copia);
      });
      return resposta;
    }).catch(function () {
      return caches.match(evento.request);
    })
  );
});

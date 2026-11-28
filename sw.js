/* =========================================
   Service worker: guarda os ficheiros para a app abrir sem internet.
   Em cada atualização sobe a VERSAO (e o "?v=" no index.html).
   ========================================= */

var VERSAO = "lembretes-v32";

var FICHEIROS = [
  "./",
  "index.html",
  "style.css?v=32",
  "app.js?v=32",
  "manifest.json",
  "calendario.html",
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
        // Não apagar a memória do ficheiro do Calendário
        if (nome !== VERSAO && nome !== "lembretes-ics") {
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

  // calendario.ics: entregar o ficheiro que a app acabou de preparar
  // (com o tipo "text/calendar", o iPhone mostra "Adicionar ao Calendário")
  var endereco = new URL(evento.request.url);
  if (endereco.pathname.endsWith("/calendario.ics")) {
    evento.respondWith(
      caches.open("lembretes-ics").then(function (cache) {
        return cache.match("calendario.ics");
      }).then(function (resposta) {
        return resposta || new Response("Ficheiro não encontrado.", { status: 404 });
      })
    );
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
      // ignoreSearch: encontra a cópia mesmo com "?n=..." no endereço (ex.: calendario.html?n=123)
      return caches.match(evento.request, { ignoreSearch: true });
    })
  );
});

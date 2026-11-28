/* =========================================
   LEMBRETES - lógica da app
   ========================================= */

/* ---------- 1. Ajustes do ecrã ---------- */

// Está instalada no ecrã principal do iPhone?
var instalada = window.navigator.standalone === true;

if (instalada) {
  // Correção do bug do iPhone: usar a altura real do ecrã
  // em vez da altura que o iPhone calcula mal ao abrir.
  document.documentElement.classList.add("instalada");
  var altura = screen.height + "px";
  document.documentElement.style.height = altura;
  document.body.style.height = altura;
  document.getElementById("app").style.height = altura;
}

// Pré-visualização no PC: mostra a moldura do iPhone 15
// quando a janela é larga (computador) e a app não está instalada.
function verificarMoldura() {
  if (!instalada && window.innerWidth > 500) {
    document.documentElement.classList.add("moldura");
  } else {
    document.documentElement.classList.remove("moldura");
  }
}
verificarMoldura();
window.addEventListener("resize", verificarMoldura);

// Bloquear o zoom com dois dedos (Safari)
document.addEventListener("gesturestart", function (e) {
  e.preventDefault();
});

// Bloquear o scroll da página inteira.
// Só deixa deslizar dentro das zonas com a classe "desliza".
document.addEventListener("touchmove", function (e) {
  if (!e.target.closest(".desliza")) {
    e.preventDefault();
  }
}, { passive: false });


/* ---------- 2. Dados (guardados só no iPhone) ---------- */

var CHAVE = "lembretes_dados";

// Cada item é livre (não há tipos fixos):
// {
//   id, titulo, descricao,
//   data: "AAAA-MM-DD", hora: "HH:MM" ou "" (sem hora = o dia todo),
//   repetir: { tipo: "nao" | "diario" | "semanal" | "mensal" | "anual", dias: [0..6] },
//   avisos: [ { modo: "antes", minutos: 180 }            -> 3 h antes da hora
//             { modo: "dia", dias: 1, hora: "21:00" } ], -> 1 dia antes às 21:00
//   calendario: "nao" | "sim" | "alterado",
//   importante: true/false            -> aparece sempre nos Próximos (os outros só a 30 dias ou menos)
//   concluidos: ["AAAA-MM-DD", ...]   -> dias em que foi marcado como concluído
// }
var dados = carregarDados();
if (!dados.periodos) {
  dados.periodos = []; // dados antigos, de antes dos Períodos
}

function carregarDados() {
  var texto = localStorage.getItem(CHAVE);
  if (texto) {
    try {
      return JSON.parse(texto);
    } catch (erro) {
      // Se os dados estiverem estragados, começa vazio
    }
  }
  return { itens: [], periodos: [], definicoes: {} };
}

function guardarDados() {
  localStorage.setItem(CHAVE, JSON.stringify(dados));
}


/* ---------- 3. Datas ---------- */

var DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
var MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// "2026-12-03" -> Date (meia-noite, hora local)
function lerData(texto) {
  var partes = texto.split("-");
  return new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
}

// Meia-noite de um dia
function inicioDoDia(data) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate());
}

// Quantos dias tem o mês de uma data
function diasDoMes(data) {
  return new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate();
}

// Diferença em dias entre duas datas (só conta os dias, não as horas)
function diferencaDias(a, b) {
  return Math.round((inicioDoDia(b) - inicioDoDia(a)) / 86400000);
}

// Date -> "qua, 3 dez"
function textoData(data) {
  return DIAS_SEMANA[data.getDay()] + ", " + data.getDate() + " " + MESES[data.getMonth()];
}

// O item acontece neste dia?
function ocorreEm(item, dia) {
  var inicio = lerData(item.data);
  if (dia < inicio) {
    return false;
  }

  var repetir = item.repetir.tipo;

  if (repetir === "nao") {
    return diferencaDias(inicio, dia) === 0;
  }
  if (repetir === "diario") {
    return true;
  }
  if (repetir === "semanal") {
    return item.repetir.dias.indexOf(dia.getDay()) !== -1;
  }
  if (repetir === "mensal") {
    // Dia 31 num mês com 30 dias passa para o último dia do mês
    var diaCerto = Math.min(inicio.getDate(), diasDoMes(dia));
    return dia.getDate() === diaCerto;
  }
  if (repetir === "anual") {
    if (dia.getMonth() !== inicio.getMonth()) {
      return false;
    }
    var diaCerto2 = Math.min(inicio.getDate(), diasDoMes(dia)); // 29 fev -> 28 fev
    return dia.getDate() === diaCerto2;
  }
  return false;
}

// Próxima vez que o item acontece (a partir de agora). Devolve Date ou null.
function proximaOcorrencia(item, agora) {
  var hoje = inicioDoDia(agora);

  // Procura dia a dia, até pouco mais de um ano
  for (var i = 0; i < 400; i++) {
    var dia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i);
    if (!ocorreEm(item, dia)) {
      continue;
    }
    // Sem hora: o dia todo conta
    if (!item.hora) {
      return dia;
    }
    // Com hora: hoje conta sempre (fica até ao fim do dia, mesmo que a hora já tenha passado);
    // nos outros dias, a hora certa
    var h = item.hora.split(":");
    return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), Number(h[0]), Number(h[1]));
  }
  return null;
}

// Texto curto da direita: "hoje", "em 3 h", "amanhã", "em 5 dias"
function textoQuando(momento, temHora, agora) {
  var dias = diferencaDias(agora, momento);
  // Já passou (no calendário podem aparecer dias antigos)
  if (dias < 0) {
    return dias === -1 ? "ontem" : "há " + (-dias) + " dias";
  }
  if (dias === 0 && temHora && momento < agora) {
    return "já passou";
  }
  if (dias === 0) {
    if (!temHora) {
      return "hoje";
    }
    var minutos = Math.round((momento - agora) / 60000);
    if (minutos < 60) {
      return "em " + minutos + " min";
    }
    return "em " + Math.round(minutos / 60) + " h";
  }
  if (dias === 1) {
    return "amanhã";
  }
  return "em " + dias + " dias";
}


// Date -> "2026-12-03"
function dataParaTexto(data) {
  var m = String(data.getMonth() + 1).padStart(2, "0");
  var d = String(data.getDate()).padStart(2, "0");
  return data.getFullYear() + "-" + m + "-" + d;
}

// Textos da repetição
var TEXTO_REPETIR = {
  nao: "Não repete",
  diario: "Todos os dias",
  semanal: "Todas as semanas",
  mensal: "Todos os meses",
  anual: "Todos os anos"
};

// Texto de um aviso: "3 h antes", "1 dia antes às 21:00"...
function textoAviso(aviso) {
  if (aviso.modo === "antes") {
    if (aviso.minutos === 0) return "Na hora";
    if (aviso.minutos < 60) return aviso.minutos + " min antes";
    return (aviso.minutos / 60) + " h antes";
  }
  if (aviso.dias === 0) return "No dia às " + aviso.hora;
  if (aviso.dias === 1) return "1 dia antes às " + aviso.hora;
  if (aviso.dias === 7) return "1 semana antes às " + aviso.hora;
  return aviso.dias + " dias antes às " + aviso.hora;
}


/* ---------- 4. Ícones ---------- */

var ICONES = {
  mais: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  voltar: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  seguinte: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  tirar: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};


/* ---------- 5. Ecrã Próximos ---------- */

// Evita que textos escritos pelo utilizador estraguem o HTML
function seguro(texto) {
  var div = document.createElement("div");
  div.textContent = texto || "";
  return div.innerHTML;
}

// Eventos que não são importantes só aparecem nos Próximos a partir de quantos dias antes
var DIAS_A_MOSTRAR = 30;

function mostrarProximos() {
  var agora = new Date();
  var lista = document.getElementById("lista-proximos");

  // 1) Calcular a próxima vez de cada item.
  //    Os importantes aparecem sempre; os outros só quando faltam 30 dias ou menos.
  var proximos = [];
  for (var i = 0; i < dados.itens.length; i++) {
    var momento = proximaOcorrencia(dados.itens[i], agora);
    if (!momento) {
      continue;
    }
    if (dados.itens[i].importante || diferencaDias(agora, momento) <= DIAS_A_MOSTRAR) {
      proximos.push({ item: dados.itens[i], momento: momento });
    }
  }

  if (proximos.length === 0) {
    if (dados.itens.length === 0) {
      lista.innerHTML = '<p class="vazio">Ainda não tens nada.<br>Toca em + para criar.</p>';
    } else {
      lista.innerHTML = '<p class="vazio">Nada nos próximos ' + DIAS_A_MOSTRAR + ' dias.</p>';
    }
    return;
  }

  // 2) Ordenar do mais próximo para o mais distante
  proximos.sort(function (a, b) {
    return a.momento - b.momento;
  });

  // 3) Separar por grupos
  var grupos = [
    { nome: "Hoje", itens: [] },
    { nome: "Amanhã", itens: [] },
    { nome: "Esta semana", itens: [] },
    { nome: "Mais tarde", itens: [] }
  ];
  for (var j = 0; j < proximos.length; j++) {
    var dias = diferencaDias(agora, proximos[j].momento);
    if (dias === 0) grupos[0].itens.push(proximos[j]);
    else if (dias === 1) grupos[1].itens.push(proximos[j]);
    else if (dias < 7) grupos[2].itens.push(proximos[j]);
    else grupos[3].itens.push(proximos[j]);
  }

  // No grupo Hoje, os concluídos passam para o fim
  grupos[0].itens.sort(function (a, b) {
    var ca = estaConcluido(a.item, a.momento) ? 1 : 0;
    var cb = estaConcluido(b.item, b.momento) ? 1 : 0;
    return ca - cb;
  });

  // 4) Criar o HTML
  var html = "";
  for (var g = 0; g < grupos.length; g++) {
    if (grupos[g].itens.length === 0) {
      continue;
    }
    html += '<div class="grupo-titulo">' + grupos[g].nome + "</div>";
    html += '<div class="grupo">';
    for (var k = 0; k < grupos[g].itens.length; k++) {
      html += criarCartao(grupos[g].itens[k], agora);
    }
    html += "</div>";
  }
  lista.innerHTML = html;
}

var DIAS_SEMANA_LONGOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
var REPETE_CURTO = { nao: "Não", diario: "Diário", semanal: "Semanal", mensal: "Mensal", anual: "Anual" };

// Cartão (opção F):
// hora à esquerda, separada por uma linha | título e detalhes ao meio | visto à direita (se concluído)
function criarCartao(proximo, agora) {
  var item = proximo.item;
  var momento = proximo.momento;
  var diasAte = diferencaDias(agora, momento);
  var concluido = estaConcluido(item, momento);

  // Esquerda: hora (ou "Dia todo")
  var esquerda = item.hora
    ? '<div class="cartao-hora">' + item.hora + "</div>"
    : '<div class="cartao-hora dia-todo">Dia<br>todo</div>';

  // Título: ponto branco antes se ainda falta adicionar ao Calendário
  var ponto = item.calendario !== "sim" && !concluido ? '<span class="ponto-calendario"></span>' : "";

  // Quanto falta (curto)
  var quando = "";
  if (concluido) {
    quando = "concluído";
  } else if (diasAte === 0) {
    quando = item.hora ? textoQuando(momento, true, agora) : "";
  } else if (diasAte >= 2) {
    quando = "em " + diasAte + " dias";
  } else if (diasAte < 0) {
    quando = textoQuando(momento, !!item.hora, agora); // dias que já passaram (no calendário)
  }

  // Linha de baixo: data (só se não for hoje nem amanhã, porque o grupo já diz o dia)
  // e, no fim e em destaque, quanto falta.
  // Assim o título fica com a largura toda e não corta.
  var partes = [];
  if (diasAte !== 0 && diasAte !== 1) {
    partes.push(DIAS_SEMANA_LONGOS[momento.getDay()].toLowerCase() + ", " + momento.getDate() + " " + MESES[momento.getMonth()]);
  }
  if (quando) {
    partes.push('<span class="sub-quando">' + quando + "</span>");
  }
  var sub = partes.length > 0 ? '<div class="cartao-sub">' + partes.join(" · ") + "</div>" : "";

  // Direita: só o visto, quando está concluído
  var direita = concluido ? ICONE_CONCLUIDO : "";

  // Só se pode concluir hoje ou dias que já passaram (nunca dias à frente)
  var podeConcluir = diasAte <= 0 ? "1" : "0";
  var classes = "cartao" + (concluido ? " concluido" : "");

  return '<div class="' + classes + '" data-id="' + item.id + '" data-dia="' + dataParaTexto(momento) +
    '" data-pode="' + podeConcluir + '">' +
    '<div class="cartao-esquerda">' + esquerda + "</div>" +
    '<div class="cartao-meio">' +
      '<div class="cartao-titulo">' + ponto + seguro(item.titulo) + "</div>" +
      sub +
    "</div>" +
    '<div class="cartao-direita">' + direita + "</div>" +
  "</div>";
}

// Ícone de concluído (visto dentro de um círculo)
var ICONE_CONCLUIDO = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/></svg>';

// O item está concluído no dia desta ocorrência?
function estaConcluido(item, momento) {
  return !!item.concluidos && item.concluidos.indexOf(dataParaTexto(momento)) !== -1;
}

// Marcar ou desmarcar como concluído (só esse dia; nas repetições os outros dias não mudam)
function alternarConcluido(id, dia) {
  for (var i = 0; i < dados.itens.length; i++) {
    var item = dados.itens[i];
    if (item.id === id) {
      if (!item.concluidos) {
        item.concluidos = [];
      }
      var pos = item.concluidos.indexOf(dia);
      if (pos === -1) {
        item.concluidos.push(dia);
      } else {
        item.concluidos.splice(pos, 1);
      }
    }
  }
  guardarDados();
  atualizarEcras();

  // Pequeno salto no cartão que acabou de mudar
  var cartoes = document.querySelectorAll('.cartao[data-id="' + id + '"][data-dia="' + dia + '"]');
  for (var c = 0; c < cartoes.length; c++) {
    cartoes[c].classList.add("acabou-de-mudar");
  }
}

// Um toque abre o item; dois toques seguidos marcam como concluído.
// Nos cartões que não se podem concluir (dias à frente), um toque abre logo.
var toqueEspera = null;   // temporizador do primeiro toque
var toqueCartao = null;   // cartão do primeiro toque

function tocarCartao(e) {
  var cartao = e.target.closest(".cartao");
  if (!cartao) {
    return;
  }
  var id = cartao.getAttribute("data-id");
  var dia = cartao.getAttribute("data-dia");

  if (cartao.getAttribute("data-pode") !== "1") {
    abrirItem(id);
    return;
  }

  // Segundo toque no mesmo cartão: concluir
  if (toqueEspera && toqueCartao === id + dia) {
    clearTimeout(toqueEspera);
    toqueEspera = null;
    alternarConcluido(id, dia);
    return;
  }

  // Primeiro toque: espera um bocadinho para ver se vem o segundo
  clearTimeout(toqueEspera);
  toqueCartao = id + dia;
  toqueEspera = setTimeout(function () {
    toqueEspera = null;
    abrirItem(id);
  }, 280);
}

document.getElementById("lista-proximos").addEventListener("click", tocarCartao);


/* ---------- Animações ---------- */

// Faz os grupos de cartões de uma lista entrarem um a um (subir e aparecer).
// Só se usa ao abrir a app e ao mudar de separador, nunca na atualização de minuto a minuto.
function animarEntrada(lista) {
  var cartoes = lista.querySelectorAll(".grupo-titulo, .grupo, .seccao-titulo, .linhas");
  for (var i = 0; i < cartoes.length; i++) {
    cartoes[i].style.setProperty("--i", Math.min(i, 8)); // atraso máximo: 8 cartões
  }
  lista.classList.remove("anima-entrada");
  void lista.offsetWidth; // reinicia a animação
  lista.classList.add("anima-entrada");
}

// Reinicia uma animação de "trocar" (para a folha e o calendário)
function animarTroca(elemento, classe) {
  elemento.classList.remove("troca-esq", "troca-dir", "troca");
  void elemento.offsetWidth;
  elemento.classList.add(classe);
}


/* ---------- 6. Barra de navegação ---------- */

var botoesBarra = document.querySelectorAll(".barra-botao");
var marcador = document.getElementById("barra-marcador");

for (var b = 0; b < botoesBarra.length; b++) {
  botoesBarra[b].addEventListener("click", mudarEcra);
}

function mudarEcra() {
  var idEcra = this.getAttribute("data-ecra");

  // Ativar o botão e mover o marcador para baixo dele
  for (var i = 0; i < botoesBarra.length; i++) {
    var ativo = botoesBarra[i] === this;
    botoesBarra[i].classList.toggle("ativo", ativo);
    if (ativo) {
      marcador.style.transform = "translateX(" + (i * 100) + "%)";
    }
  }

  // Mostrar só o ecrã escolhido
  var ecras = document.querySelectorAll(".ecra");
  for (var j = 0; j < ecras.length; j++) {
    ecras[j].classList.toggle("ativo", ecras[j].id === idEcra);
  }

  // Os cartões do ecrã novo entram em cascata
  var lista = document.querySelector("#" + idEcra + " .conteudo");
  if (lista) {
    animarEntrada(lista);
  }
}


/* ---------- 7. Folha (painel de baixo) ---------- */

var folha = document.getElementById("folha");
var folhaFundo = document.getElementById("folha-fundo");
var folhaConteudo = document.getElementById("folha-conteudo");
var folhaRodape = document.getElementById("folha-rodape");

// Troca o que aparece na folha (formulário ou uma lista de escolha)
function porNaFolha(html, rodape) {
  folha.classList.remove("folha-curta");
  folhaConteudo.innerHTML = html;
  folhaRodape.innerHTML = rodape || "";
  folhaConteudo.scrollTop = 0;
  animarTroca(folhaConteudo, "troca");
}

function abrirFolha() {
  folha.classList.add("aberta");
  folhaFundo.classList.add("aberta");
}

function fecharFolha() {
  folha.classList.remove("aberta");
  folhaFundo.classList.remove("aberta");
  document.activeElement.blur(); // esconde o teclado
}

// Tocar fora da folha fecha-a (sem botões "Cancelar")
folhaFundo.addEventListener("click", fecharFolha);


/* ---------- 8. Formulário (criar e editar) ---------- */

// Cópia do item enquanto está a ser editado.
// Só passa para os dados quando se toca em "Guardar".
var rascunho = null;
var idEmEdicao = null; // null = item novo
var tipoEmEdicao = "item"; // "item" (evento) ou "periodo"

// Botão + : item novo, com a data de hoje
document.getElementById("botao-novo").addEventListener("click", function () {
  idEmEdicao = null;
  tipoEmEdicao = "item";
  rascunho = {
    id: "",
    titulo: "",
    descricao: "",
    data: dataParaTexto(new Date()),
    hora: "",
    repetir: { tipo: "nao", dias: [] },
    avisos: [],
    calendario: "nao",
    concluidos: [],
    importante: false
  };
  mostrarFormulario();
  abrirFolha();
});

// Abrir um item que já existe
function abrirItem(id) {
  for (var i = 0; i < dados.itens.length; i++) {
    if (dados.itens[i].id === id) {
      idEmEdicao = id;
      tipoEmEdicao = "item";
      rascunho = JSON.parse(JSON.stringify(dados.itens[i])); // cópia
      mostrarDetalhe(); // primeiro só se vê o evento; "Editar" abre o formulário
      abrirFolha();
      return;
    }
  }
}

// Ver o evento: título, quando e descrição, com os botões Editar e Apagar
function mostrarDetalhe() {
  contextoFolha = "detalhe";
  var item = rascunho;

  // Quando: a próxima vez que acontece (ou a data, se já passou)
  var momento = proximaOcorrencia(item, new Date()) || lerData(item.data);
  var quando = DIAS_SEMANA_LONGOS[momento.getDay()] + ", " + momento.getDate() + " de " +
    NOMES_MES[momento.getMonth()].toLowerCase();
  quando += " · " + (item.hora ? item.hora : "todo o dia");
  if (item.repetir.tipo !== "nao") {
    quando += " · " + TEXTO_REPETIR[item.repetir.tipo].toLowerCase();
  }

  var html = '<div class="detalhe-titulo">' + seguro(item.titulo) + "</div>";
  html += '<div class="detalhe-quando">' + quando + "</div>";
  if (item.descricao) {
    html += '<div class="detalhe-descricao">' + seguro(item.descricao) + "</div>";
  } else {
    html += '<div class="detalhe-descricao vazia">Sem descrição</div>';
  }

  var rodape = '<div class="botoes-detalhe">' +
    '<button class="botao-principal" data-acao="editar">Editar</button>' +
    '<button class="botao-calendario" data-acao="apagar">Apagar</button>' +
  "</div>";

  porNaFolha(html, rodape);
  folha.classList.add("folha-curta");
}

function mostrarFormulario() {
  contextoFolha = "formulario";
  var html = "";
  html += '<div class="folha-titulo">' + (idEmEdicao ? "Editar" : "Novo") + "</div>";
  html += '<input class="campo" id="campo-titulo" type="text" placeholder="Título" maxlength="80">';
  html += '<textarea class="campo" id="campo-descricao" placeholder="Descrição (opcional)" maxlength="300"></textarea>';

  // Importante: aparece sempre nos Próximos, mesmo que falte muito tempo
  html += '<div class="linhas">';
  html += '<button class="linha" data-acao="importante">' +
    '<span class="linha-nome">Importante</span>' +
    '<span class="interruptor' + (rascunho.importante ? " ligado" : "") + '" id="interruptor-importante"><span></span></span></button>';
  html += "</div>";

  // Data, hora e repetição
  html += '<div class="seccao-titulo">Quando</div>';
  html += '<div class="linhas">';
  // Quando repete, a data é só o primeiro dia
  var nomeData = rascunho.repetir.tipo === "nao" ? "Data" : "Começa a";
  html += linha(nomeData, textoData(lerData(rascunho.data)) + " " + lerData(rascunho.data).getFullYear(), "data");
  html += linha("Hora", rascunho.hora ? rascunho.hora : "Sem hora", "hora");
  html += linha("Repetir", TEXTO_REPETIR[rascunho.repetir.tipo], "repetir");

  // Nas semanas: escolher os dias (segunda primeiro)
  if (rascunho.repetir.tipo === "semanal") {
    var ordem = [1, 2, 3, 4, 5, 6, 0];
    html += '<div class="dias-semana">';
    for (var i = 0; i < ordem.length; i++) {
      var escolhido = rascunho.repetir.dias.indexOf(ordem[i]) !== -1 ? " escolhido" : "";
      html += '<button class="dia-semana' + escolhido + '" data-acao="dia-semana" data-dia="' + ordem[i] + '">' +
        DIAS_SEMANA[ordem[i]] + "</button>";
    }
    html += "</div>";
  }
  html += "</div>";

  // Avisos
  html += '<div class="seccao-titulo">Avisos</div>';
  html += '<div class="linhas">';
  for (var j = 0; j < rascunho.avisos.length; j++) {
    html += '<button class="linha" data-acao="tirar-aviso" data-i="' + j + '">' +
      '<span class="linha-nome">' + textoAviso(rascunho.avisos[j]) + "</span>" + ICONES.tirar + "</button>";
  }
  // O aviso geral (das Definições) aparece aqui, mas só se muda nas Definições
  var geral = dados.definicoes.avisoGeral;
  if (geral) {
    html += '<div class="linha fixa"><span class="linha-nome">' + textoAviso(geral) + '</span><span class="linha-valor">geral</span></div>';
  }
  html += '<button class="linha acao" data-acao="novo-aviso">Adicionar aviso</button>';
  html += "</div>";

  // Botões fixos em baixo
  // Texto do botão do Calendário conforme o estado
  var textoCal = "Guardar e adicionar ao Calendário";
  if (rascunho.calendario === "sim") textoCal = "Adicionar outra vez ao Calendário";
  if (rascunho.calendario === "alterado") textoCal = "Atualizar no Calendário";

  var rodape = '<button class="botao-principal" data-acao="guardar">Guardar</button>';
  rodape += '<button class="botao-calendario" data-acao="calendario">' + textoCal + "</button>";

  porNaFolha(html, rodape);

  // Pôr os textos depois de criar o HTML (assim nada estraga o HTML)
  document.getElementById("campo-titulo").value = rascunho.titulo;
  document.getElementById("campo-descricao").value = rascunho.descricao;
}

// Uma linha: nome à esquerda, valor e seta à direita
function linha(nome, valor, acao) {
  return '<button class="linha" data-acao="' + acao + '">' +
    '<span class="linha-nome">' + nome + "</span>" +
    '<span class="linha-valor">' + valor + "</span>" +
  "</button>";
}

// Guardar o que se escreve no rascunho
folhaConteudo.addEventListener("input", function (e) {
  if (e.target.id === "campo-titulo") {
    rascunho.titulo = e.target.value;
    e.target.classList.remove("erro");
  }
  if (e.target.id === "campo-descricao") {
    rascunho.descricao = e.target.value;
  }
});

// O que conta para o Calendário (se isto mudar, o evento no Calendário fica desatualizado)
function partesDoCalendario(item) {
  return JSON.stringify([item.titulo, item.descricao, item.data, item.hora, item.repetir, item.avisos]);
}

// paraCalendario = true quando se toca em "Adicionar ao Calendário"
function guardarItem(paraCalendario) {
  rascunho.titulo = rascunho.titulo.trim();
  rascunho.descricao = rascunho.descricao.trim();

  // O título é obrigatório
  if (rascunho.titulo === "") {
    var campo = document.getElementById("campo-titulo");
    campo.classList.remove("erro");
    void campo.offsetWidth; // reinicia a animação
    campo.classList.add("erro");
    return;
  }

  // Semanas sem dias escolhidos: usa o dia da semana da data
  if (rascunho.repetir.tipo === "semanal" && rascunho.repetir.dias.length === 0) {
    rascunho.repetir.dias = [lerData(rascunho.data).getDay()];
  }

  if (idEmEdicao) {
    for (var i = 0; i < dados.itens.length; i++) {
      if (dados.itens[i].id === idEmEdicao) {
        // Se já estava no Calendário e mudou alguma coisa, fica marcado como alterado
        if (dados.itens[i].calendario === "sim" && partesDoCalendario(dados.itens[i]) !== partesDoCalendario(rascunho)) {
          rascunho.calendario = "alterado";
        }
        dados.itens[i] = rascunho;
      }
    }
  } else {
    rascunho.id = Date.now().toString(36);
    dados.itens.push(rascunho);
  }

  // Gerar o ficheiro para o Calendário do iPhone
  if (paraCalendario) {
    descarregarIcs([rascunho], rascunho.titulo);
    rascunho.calendario = "sim";
  }

  guardarDados();
  atualizarEcras();
  fecharFolha();
}

// Apagar: abre uma confirmação no centro do ecrã ("Apagar" ou "Cancelar")
function apagarItem() {
  var titulo = rascunho ? rascunho.titulo : "";
  document.getElementById("confirmar-texto").textContent = "Queres mesmo apagar \u201c" + titulo + "\u201d?";
  document.querySelector(".confirmar-titulo").textContent = tipoEmEdicao === "periodo" ? "Apagar período" : "Apagar evento";
  document.getElementById("confirmar").classList.add("aberta");
}

function fecharConfirmacao() {
  document.getElementById("confirmar").classList.remove("aberta");
}

// Apagar de vez (depois de confirmar)
function apagarDeVez() {
  fecharConfirmacao();

  // Estava no Calendário do iPhone? A app não lhe consegue mexer,
  // por isso guarda o dia do evento para abrir o Calendário nesse dia
  var momentoNoCalendario = null;
  if (tipoEmEdicao === "periodo") {
    dados.periodos = dados.periodos.filter(function (p) {
      if (p.id === idEmEdicao && p.calendario !== "nao") {
        momentoNoCalendario = lerData(p.inicio);
      }
      return p.id !== idEmEdicao;
    });
  } else {
    dados.itens = dados.itens.filter(function (item) {
      if (item.id === idEmEdicao && item.calendario !== "nao") {
        momentoNoCalendario = proximaOcorrencia(item, new Date()) || lerData(item.data);
      }
      return item.id !== idEmEdicao;
    });
  }
  guardarDados();
  atualizarEcras();
  fecharFolha();
  if (momentoNoCalendario) {
    mostrarAviso("No Calendário, toca no evento e apaga-o");
    abrirCalendarioNoDia(momentoNoCalendario);
  }
}

// Abre a app Calendário do iPhone no dia e hora indicados.
// "calshow:" recebe os segundos que passaram desde 1 de janeiro de 2001 (é assim que o iPhone conta).
function abrirCalendarioNoDia(momento) {
  var segundos = Math.floor((momento.getTime() - Date.UTC(2001, 0, 1)) / 1000);
  setTimeout(function () {
    location.href = "calshow:" + segundos;
  }, 400); // deixa fechar a folha antes de mudar de app
}

document.getElementById("confirmar-apagar").addEventListener("click", apagarDeVez);
document.getElementById("confirmar-cancelar").addEventListener("click", fecharConfirmacao);
// Tocar fora da caixa também cancela
document.getElementById("confirmar").addEventListener("click", function (e) {
  if (e.target === this) {
    fecharConfirmacao();
  }
});

// Aviso pequeno no topo, que desaparece sozinho
var temporizadorAviso = null;

function mostrarAviso(texto) {
  var aviso = document.getElementById("aviso-topo");
  aviso.textContent = texto;
  aviso.classList.add("visivel");
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(function () {
    aviso.classList.remove("visivel");
  }, 3500);
}


/* ---------- 9. Listas de escolha (feitas pela app) ---------- */

// Topo de cada lista: seta para voltar ao formulário + título
function topoEscolha(titulo) {
  return '<div class="escolha-topo">' +
    '<button class="voltar" data-acao="voltar">' + ICONES.voltar + "</button>" +
    '<div class="folha-titulo">' + titulo + "</div><span></span>" +
  "</div>";
}

// --- Data: calendário do mês ---
var mesVisto = null;       // primeiro dia do mês que está à vista
var dataTemp = "";         // data escolhida enquanto se escolhe ("AAAA-MM-DD")
var tituloData = "Data";   // título da lista
var aoEscolherData = null; // o que fazer quando a data está escolhida

// Abre o calendário do mês para escolher uma data (eventos e períodos)
function escolherData(titulo, valor, funcao) {
  tituloData = titulo;
  dataTemp = valor;
  aoEscolherData = funcao;
  mesVisto = null;
  mostrarEscolhaData();
}

function mostrarEscolhaData() {
  var escolhida = lerData(dataTemp);
  if (!mesVisto) {
    mesVisto = new Date(escolhida.getFullYear(), escolhida.getMonth(), 1);
  }
  var hoje = inicioDoDia(new Date());
  var nomesMes = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho",
    "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

  var html = topoEscolha(tituloData);
  html += '<div class="mes-topo">' +
    '<button data-acao="mes-anterior">' + ICONES.voltar + "</button>" +
    "<span>" + nomesMes[mesVisto.getMonth()] + " " + mesVisto.getFullYear() + "</span>" +
    '<button data-acao="mes-seguinte">' + ICONES.seguinte + "</button>" +
  "</div>";

  html += '<div class="grelha-mes">';
  var cabecas = ["S", "T", "Q", "Q", "S", "S", "D"];
  for (var c = 0; c < 7; c++) {
    html += '<div class="cabeca">' + cabecas[c] + "</div>";
  }

  // Espaços vazios antes do dia 1 (a semana começa à segunda)
  var vazios = (mesVisto.getDay() + 6) % 7;
  for (var v = 0; v < vazios; v++) {
    html += "<span></span>";
  }

  var total = diasDoMes(mesVisto);
  for (var d = 1; d <= total; d++) {
    var dia = new Date(mesVisto.getFullYear(), mesVisto.getMonth(), d);
    var classes = "dia-mes";
    if (dia.getTime() === hoje.getTime()) classes += " hoje";
    if (dia.getTime() === escolhida.getTime()) classes += " escolhido";
    html += '<button class="' + classes + '" data-acao="escolher-dia" data-data="' + dataParaTexto(dia) + '">' + d + "</button>";
  }
  html += "</div>";

  porNaFolha(html);
}

// --- Hora: grelha de horas e de minutos ---
var horaTemp = null;        // { h: 18, m: 0 } enquanto se escolhe
var aoEscolherHora = null;  // o que fazer quando a hora está escolhida
var tituloHora = "";
var permitirSemHora = false;

function escolherHora(titulo, valorAtual, semHora, funcao) {
  tituloHora = titulo;
  permitirSemHora = semHora;
  aoEscolherHora = funcao;
  if (valorAtual) {
    var partes = valorAtual.split(":");
    horaTemp = { h: Number(partes[0]), m: Number(partes[1]) };
  } else {
    horaTemp = { h: 9, m: 0 };
  }
  mostrarEscolhaHora();
}

function mostrarEscolhaHora() {
  var dois = function (n) { return String(n).padStart(2, "0"); };

  var html = topoEscolha(tituloHora);
  html += '<div class="hora-grande">' + dois(horaTemp.h) + ":" + dois(horaTemp.m) + "</div>";

  html += '<div class="seccao-titulo">Hora</div><div class="grelha">';
  for (var h = 0; h < 24; h++) {
    var e1 = h === horaTemp.h ? " escolhido" : "";
    html += '<button class="opcao' + e1 + '" data-acao="escolher-h" data-h="' + h + '">' + dois(h) + "</button>";
  }
  html += "</div>";

  html += '<div class="seccao-titulo">Minutos</div><div class="grelha">';
  for (var m = 0; m < 60; m += 5) {
    var e2 = m === horaTemp.m ? " escolhido" : "";
    html += '<button class="opcao' + e2 + '" data-acao="escolher-m" data-m="' + m + '">' + dois(m) + "</button>";
  }
  html += "</div>";

  var rodape = '<button class="botao-principal" data-acao="confirmar-hora">Escolher ' + dois(horaTemp.h) + ":" + dois(horaTemp.m) + "</button>";
  if (permitirSemHora) {
    rodape += '<button class="botao-apagar" data-acao="sem-hora">Sem hora (o dia todo)</button>';
  }
  porNaFolha(html, rodape);
}

// --- Repetir ---
function mostrarEscolhaRepetir() {
  var html = topoEscolha("Repetir");
  html += '<div class="linhas">';
  var tipos = ["nao", "diario", "semanal", "mensal", "anual"];
  for (var i = 0; i < tipos.length; i++) {
    var marca = tipos[i] === rascunho.repetir.tipo ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : "<span></span>";
    html += '<button class="linha" data-acao="escolher-repetir" data-tipo="' + tipos[i] + '">' +
      '<span class="linha-nome">' + TEXTO_REPETIR[tipos[i]] + "</span>" + marca + "</button>";
  }
  html += "</div>";
  porNaFolha(html);
}

// --- Novo aviso ---
function mostrarEscolhaAviso() {
  var html = topoEscolha("Novo aviso");

  // "Antes da hora" só faz sentido se o item tiver hora
  if (rascunho.hora) {
    html += '<div class="seccao-titulo">Antes das ' + rascunho.hora + "</div>";
    html += '<div class="grelha tres">';
    var minutos = [0, 5, 10, 15, 30, 60, 120, 180, 360];
    for (var i = 0; i < minutos.length; i++) {
      html += '<button class="opcao" data-acao="aviso-antes" data-min="' + minutos[i] + '">' +
        textoAviso({ modo: "antes", minutos: minutos[i] }).replace(" antes", "") + "</button>";
    }
    html += "</div>";
  }

  // Uns dias antes, a uma hora à escolha
  html += '<div class="seccao-titulo">Dias antes, a uma hora</div>';
  html += '<div class="grelha tres">';
  var dias = [0, 1, 2, 3, 7];
  var nomes = ["No dia", "1 dia", "2 dias", "3 dias", "1 semana"];
  for (var j = 0; j < dias.length; j++) {
    html += '<button class="opcao" data-acao="aviso-dia" data-dias="' + dias[j] + '">' + nomes[j] + "</button>";
  }
  html += "</div>";

  porNaFolha(html);
}

function juntarAviso(aviso) {
  // Não repetir avisos iguais
  var texto = textoAviso(aviso);
  for (var i = 0; i < rascunho.avisos.length; i++) {
    if (textoAviso(rascunho.avisos[i]) === texto) {
      mostrarFormulario();
      return;
    }
  }
  rascunho.avisos.push(aviso);
  mostrarFormulario();
}


/* ---------- 10. Toques dentro da folha ---------- */

folha.addEventListener("click", function (e) {
  var botao = e.target.closest("[data-acao]");
  if (!botao) {
    return;
  }
  var acao = botao.getAttribute("data-acao");

  // Formulário
  if (acao === "confirmar-importar") importarCopia();
  if (acao === "guardar") guardarItem(false);
  if (acao === "calendario") guardarItem(true);
  if (acao === "apagar") apagarItem();
  if (acao === "editar") {
    if (tipoEmEdicao === "periodo") mostrarFormularioPeriodo();
    else mostrarFormulario();
  }
  if (acao === "importante") {
    rascunho.importante = !rascunho.importante;
    document.getElementById("interruptor-importante").classList.toggle("ligado", rascunho.importante);
  }
  if (acao === "voltar") {
    if (contextoFolha === "aviso-geral") mostrarEscolhaAvisoGeral();
    else if (contextoFolha === "periodo") mostrarFormularioPeriodo();
    else mostrarFormulario();
  }

  // Aviso geral (Definições)
  if (acao === "geral-desligar") definirAvisoGeral(null);
  if (acao === "geral-dia") {
    var diasGeral = Number(botao.getAttribute("data-dias"));
    var horaAtual = dados.definicoes.avisoGeral ? dados.definicoes.avisoGeral.hora : "09:00";
    escolherHora("Hora do aviso", horaAtual, false, function (valor) {
      definirAvisoGeral({ modo: "dia", dias: diasGeral, hora: valor });
    });
  }

  if (acao === "data") {
    escolherData(rascunho.repetir.tipo === "nao" ? "Data" : "Começa a", rascunho.data, function (valor) {
      rascunho.data = valor;
      mostrarFormulario();
    });
  }
  if (acao === "hora") {
    escolherHora("Hora", rascunho.hora, true, function (valor) {
      rascunho.hora = valor;
      // Sem hora, os avisos "X min antes" deixam de fazer sentido
      if (!valor) {
        rascunho.avisos = rascunho.avisos.filter(function (a) { return a.modo !== "antes"; });
      }
      mostrarFormulario();
    });
  }
  if (acao === "repetir") mostrarEscolhaRepetir();
  if (acao === "novo-aviso") mostrarEscolhaAviso();

  if (acao === "tirar-aviso") {
    rascunho.avisos.splice(Number(botao.getAttribute("data-i")), 1);
    mostrarFormulario();
  }

  if (acao === "dia-semana") {
    var dia = Number(botao.getAttribute("data-dia"));
    var pos = rascunho.repetir.dias.indexOf(dia);
    if (pos === -1) {
      rascunho.repetir.dias.push(dia);
    } else {
      rascunho.repetir.dias.splice(pos, 1);
    }
    botao.classList.toggle("escolhido");
  }

  // Data
  if (acao === "mes-anterior") {
    mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() - 1, 1);
    mostrarEscolhaData();
  }
  if (acao === "mes-seguinte") {
    mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() + 1, 1);
    mostrarEscolhaData();
  }
  if (acao === "escolher-dia") {
    aoEscolherData(botao.getAttribute("data-data"));
  }

  // Hora
  if (acao === "escolher-h") {
    horaTemp.h = Number(botao.getAttribute("data-h"));
    mostrarEscolhaHora();
  }
  if (acao === "escolher-m") {
    horaTemp.m = Number(botao.getAttribute("data-m"));
    mostrarEscolhaHora();
  }
  if (acao === "confirmar-hora") {
    aoEscolherHora(String(horaTemp.h).padStart(2, "0") + ":" + String(horaTemp.m).padStart(2, "0"));
  }
  if (acao === "sem-hora") aoEscolherHora("");

  // Repetir
  if (acao === "escolher-repetir") {
    rascunho.repetir.tipo = botao.getAttribute("data-tipo");
    if (rascunho.repetir.tipo === "semanal" && rascunho.repetir.dias.length === 0) {
      rascunho.repetir.dias = [lerData(rascunho.data).getDay()];
    }
    mostrarFormulario();
  }

  // Avisos
  if (acao === "aviso-antes") {
    juntarAviso({ modo: "antes", minutos: Number(botao.getAttribute("data-min")) });
  }
  if (acao === "aviso-dia") {
    var nDias = Number(botao.getAttribute("data-dias"));
    escolherHora("Hora do aviso", "09:00", false, function (valor) {
      juntarAviso({ modo: "dia", dias: nDias, hora: valor });
    });
  }
});


/* ---------- 11. Ecrã Calendário ---------- */

var NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho",
  "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

var calMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1); // mês à vista
var calDia = inicioDoDia(new Date());                                    // dia escolhido

// Itens que acontecem num dia, já com a hora certa, ordenados pela hora
function itensDoDia(dia) {
  var lista = [];
  for (var i = 0; i < dados.itens.length; i++) {
    var item = dados.itens[i];
    if (ocorreEm(item, dia)) {
      var momento = new Date(dia.getTime());
      if (item.hora) {
        var h = item.hora.split(":");
        momento.setHours(Number(h[0]), Number(h[1]));
      }
      lista.push({ item: item, momento: momento });
    }
  }
  // Os de "todo o dia" primeiro, depois pela hora
  lista.sort(function (a, b) {
    if (!a.item.hora) return -1;
    if (!b.item.hora) return 1;
    return a.momento - b.momento;
  });
  return lista;
}

function mostrarCalendario() {
  var hoje = inicioDoDia(new Date());
  document.getElementById("cal-nome-mes").textContent = NOMES_MES[calMes.getMonth()] + " " + calMes.getFullYear();

  // Cabeçalho com os dias da semana (segunda primeiro)
  var html = "";
  var cabecas = ["S", "T", "Q", "Q", "S", "S", "D"];
  for (var c = 0; c < 7; c++) {
    html += '<div class="cal-cabeca">' + cabecas[c] + "</div>";
  }

  // A grelha tem sempre 42 casas (6 semanas) para ficar sempre do mesmo tamanho.
  // As casas antes do dia 1 e depois do último dia ficam vazias.
  var recuo = (calMes.getDay() + 6) % 7;
  for (var i = 0; i < 42; i++) {
    var dia = new Date(calMes.getFullYear(), calMes.getMonth(), 1 - recuo + i);
    if (dia.getMonth() !== calMes.getMonth()) {
      html += "<span></span>";
      continue;
    }
    var classes = "cal-dia";
    if (dia.getTime() === hoje.getTime()) classes += " hoje";
    if (dia.getTime() === calDia.getTime()) classes += " escolhido";

    // Ponto por baixo do número se houver alguma coisa nesse dia
    var ponto = itensDoDia(dia).length > 0 ? '<span class="cal-ponto"></span>' : "";
    var faixa = faixaDoPeriodo(dia);

    html += '<button class="' + classes + '" data-data="' + dataParaTexto(dia) + '">' +
      "<span>" + dia.getDate() + "</span>" + ponto + faixa + "</button>";
  }
  document.getElementById("cal-grelha").innerHTML = html;

  mostrarDiaEscolhido();
}

function mostrarDiaEscolhido() {
  var agora = new Date();
  // Se o dia escolhido for hoje, o título começa por "Hoje"
  var eHoje = calDia.getTime() === inicioDoDia(agora).getTime();
  document.getElementById("cal-dia-titulo").textContent = (eHoje ? "Hoje · " : "") +
    DIAS_SEMANA_LONGOS[calDia.getDay()] + ", " + calDia.getDate() + " de " + NOMES_MES[calDia.getMonth()].toLowerCase();

  var itens = itensDoDia(calDia);
  var periodos = periodosDoDia(calDia);
  var lista = document.getElementById("cal-lista");
  if (itens.length === 0 && periodos.length === 0) {
    lista.innerHTML = '<p class="cal-vazio">Nada neste dia.</p>';
    return;
  }
  var html = "";
  // Primeiro os períodos que estão a decorrer nesse dia
  if (periodos.length > 0) {
    html += '<div class="grupo">';
    for (var p = 0; p < periodos.length; p++) {
      html += criarCartaoPeriodo(periodos[p], agora);
    }
    html += "</div>";
  }
  if (itens.length > 0) {
    html += '<div class="grupo">';
    for (var i = 0; i < itens.length; i++) {
      html += criarCartao(itens[i], agora);
    }
    html += "</div>";
  }
  lista.innerHTML = html;
  lista.scrollTop = 0;
}

// Mudar de mês: escolhe hoje (se for este mês) ou o dia 1
function mudarMes(quantos) {
  calMes = new Date(calMes.getFullYear(), calMes.getMonth() + quantos, 1);
  var hoje = inicioDoDia(new Date());
  if (hoje.getMonth() === calMes.getMonth() && hoje.getFullYear() === calMes.getFullYear()) {
    calDia = hoje;
  } else {
    calDia = new Date(calMes.getTime());
  }
  mostrarCalendario();
  animarTroca(document.getElementById("cal-grelha"), quantos > 0 ? "troca-dir" : "troca-esq");
}

document.getElementById("cal-anterior").addEventListener("click", function () { mudarMes(-1); });
document.getElementById("cal-seguinte").addEventListener("click", function () { mudarMes(1); });

// Tocar num dia: escolhe-o
document.getElementById("cal-grelha").addEventListener("click", function (e) {
  var botao = e.target.closest(".cal-dia");
  if (!botao) {
    return;
  }
  calDia = lerData(botao.getAttribute("data-data"));
  mostrarCalendario();
});

// Deslizar o dedo para o lado na grelha também muda de mês
var toqueInicioX = null;
var grelhaCal = document.getElementById("cal-grelha");
grelhaCal.addEventListener("touchstart", function (e) {
  toqueInicioX = e.touches[0].clientX;
});
grelhaCal.addEventListener("touchend", function (e) {
  if (toqueInicioX === null) return;
  var distancia = e.changedTouches[0].clientX - toqueInicioX;
  toqueInicioX = null;
  if (distancia > 60) mudarMes(-1);
  if (distancia < -60) mudarMes(1);
});

// Tocar num cartão do dia: um toque abre, dois toques concluem (como nos Próximos)
document.getElementById("cal-lista").addEventListener("click", function (e) {
  var periodo = e.target.closest(".cartao-periodo");
  if (periodo) {
    abrirPeriodo(periodo.getAttribute("data-periodo"));
    return;
  }
  tocarCartao(e);
});

// Atualiza os ecrãs (depois de guardar, apagar ou importar)
function atualizarEcras() {
  mostrarProximos();
  mostrarCalendario();
  mostrarPeriodos();
  mostrarDefinicoes();
}


/* ---------- 12. Ficheiro .ics para o Calendário do iPhone ---------- */
// O iPhone, ao abrir o ficheiro, mostra "Adicionar ao Calendário".
// A partir daí quem avisa é o próprio Calendário, mesmo com a app fechada.

// Nos textos do .ics, "\", ";" e "," levam "\" antes, e as mudanças de linha passam a "\n"
function textoIcs(texto) {
  return (texto || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

// Date -> "20261204" (dia) ou "20261204T183000" (dia e hora, na hora do telemóvel)
function dataIcs(data, comHora) {
  var t = dataParaTexto(data).split("-").join("");
  if (comHora) {
    t += "T" + String(data.getHours()).padStart(2, "0") + String(data.getMinutes()).padStart(2, "0") + "00";
  }
  return t;
}

// Minutos -> duração do .ics. Ex.: -180 -> "-PT3H" ; -1500 -> "-P1DT1H" ; 0 -> "PT0M"
function duracaoIcs(minutos) {
  var sinal = minutos < 0 ? "-" : "";
  var resto = Math.abs(minutos);
  var dias = Math.floor(resto / 1440);
  resto = resto % 1440;
  var horas = Math.floor(resto / 60);
  var mins = resto % 60;

  var texto = sinal + "P";
  if (dias > 0) texto += dias + "D";
  if (horas > 0 || mins > 0 || dias === 0) {
    texto += "T";
    if (horas > 0) texto += horas + "H";
    if (mins > 0 || horas === 0) texto += mins + "M";
  }
  return texto;
}

// Quantos minutos antes (negativo) ou depois do início do evento toca o aviso
function minutosDoAviso(item, aviso) {
  if (aviso.modo === "antes") {
    return -aviso.minutos;
  }
  // "X dias antes às HH:MM": conta a partir da meia-noite do dia do evento
  var h = aviso.hora.split(":");
  var minutosAviso = -aviso.dias * 1440 + Number(h[0]) * 60 + Number(h[1]);
  if (!item.hora) {
    return minutosAviso; // dia todo: o evento começa à meia-noite
  }
  var hi = item.hora.split(":");
  return minutosAviso - (Number(hi[0]) * 60 + Number(hi[1]));
}

// Regra de repetição (RRULE)
var DIAS_ICS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function repeticaoIcs(item, inicio) {
  var tipo = item.repetir.tipo;
  if (tipo === "diario") return "RRULE:FREQ=DAILY";
  if (tipo === "anual") return "RRULE:FREQ=YEARLY";
  if (tipo === "semanal") {
    var dias = item.repetir.dias.map(function (d) { return DIAS_ICS[d]; });
    return "RRULE:FREQ=WEEKLY;BYDAY=" + dias.join(",");
  }
  if (tipo === "mensal") {
    var dia = inicio.getDate();
    if (dia <= 28) {
      return "RRULE:FREQ=MONTHLY;BYMONTHDAY=" + dia;
    }
    // Dias 29, 30 e 31: nos meses mais curtos passa para o último dia (igual à app)
    var lista = [];
    for (var d = 28; d <= dia; d++) lista.push(d);
    return "RRULE:FREQ=MONTHLY;BYMONTHDAY=" + lista.join(",") + ";BYSETPOS=-1";
  }
  return "";
}

// Primeiro dia em que o item acontece (a partir da data escolhida)
function primeiroDia(item) {
  var inicio = lerData(item.data);
  for (var i = 0; i < 400; i++) {
    var dia = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
    if (ocorreEm(item, dia)) {
      return dia;
    }
  }
  return inicio;
}

// Avisos do evento + o aviso geral das Definições (se estiver ligado e ainda não estiver na lista)
function todosAvisos(item) {
  var lista = item.avisos.slice();
  var geral = dados.definicoes.avisoGeral;
  if (geral) {
    var repetido = lista.some(function (a) { return textoAviso(a) === textoAviso(geral); });
    if (!repetido) {
      lista.push(geral);
    }
  }
  return lista;
}

// Linhas de um evento (VEVENT) com os avisos (VALARM)
function eventoIcs(item) {
  var dia = primeiroDia(item);
  var agora = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  var linhas = [
    "BEGIN:VEVENT",
    "UID:lembrete-" + item.id + "@lembretes",
    "DTSTAMP:" + agora,
    "SUMMARY:" + textoIcs(item.titulo)
  ];

  if (item.hora) {
    // Com hora: dura 1 hora
    var h = item.hora.split(":");
    var inicio = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), Number(h[0]), Number(h[1]));
    var fim = new Date(inicio.getTime() + 60 * 60000);
    linhas.push("DTSTART:" + dataIcs(inicio, true));
    linhas.push("DTEND:" + dataIcs(fim, true));
  } else {
    // Dia todo: termina no dia seguinte (é assim no .ics)
    var seguinte = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1);
    linhas.push("DTSTART;VALUE=DATE:" + dataIcs(dia, false));
    linhas.push("DTEND;VALUE=DATE:" + dataIcs(seguinte, false));
  }

  var regra = repeticaoIcs(item, dia);
  if (regra) {
    linhas.push(regra);
  }
  if (item.descricao) {
    linhas.push("DESCRIPTION:" + textoIcs(item.descricao));
  }

  for (var i = 0; i < todosAvisos(item).length; i++) {
    linhas.push("BEGIN:VALARM");
    linhas.push("ACTION:DISPLAY");
    linhas.push("DESCRIPTION:" + textoIcs(item.titulo));
    linhas.push("TRIGGER:" + duracaoIcs(minutosDoAviso(item, todosAvisos(item)[i])));
    linhas.push("END:VALARM");
  }

  linhas.push("END:VEVENT");
  return linhas;
}

// Linhas com mais de 75 caracteres partem-se (regra do .ics): a continuação começa com espaço
function dobrarLinha(linha) {
  var partes = [];
  while (linha.length > 74) {
    partes.push(linha.slice(0, 74));
    linha = " " + linha.slice(74);
  }
  partes.push(linha);
  return partes.join("\r\n");
}

// Cria o ficheiro .ics com um ou mais eventos e descarrega-o
function descarregarIcs(itens, nome) {
  var linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lembretes//PT", "CALSCALE:GREGORIAN"];
  for (var i = 0; i < itens.length; i++) {
    // Períodos têm "inicio"; eventos têm "data"
    linhas = linhas.concat(itens[i].inicio ? periodoIcs(itens[i]) : eventoIcs(itens[i]));
  }
  linhas.push("END:VCALENDAR");
  var texto = linhas.map(dobrarLinha).join("\r\n");

  abrirIcs(texto, nome);
}

// Abre o ficheiro .ics para o iPhone mostrar "Adicionar ao Calendário".
// Na app instalada no ecrã principal, uma ligação de "descarregar" não faz nada.
// Por isso o ficheiro é guardado na memória da app e aberto como uma página do site
// (calendario.ics): é o service worker (sw.js) que o entrega ao iPhone,
// como se viesse da internet, e assim o iPhone abre o ecrã do Calendário.
function abrirIcs(texto, nome) {
  // Na app instalada no ecrã principal, o iPhone não abre ficheiros de calendário.
  // Por isso abre-se a página calendario.html numa janela por cima da app
  // (target "_blank" na app instalada abre uma janela do Safari dentro da app,
  // sem sair dela), e é lá que aparece o ecrã "Adicionar ao calendário".
  if (instalada) {
    var pagina = new URL("calendario.html", location.href).href;
    // "?n=" muda sempre, para a página carregar de novo
    var endereco = pagina + "?n=" + Date.now() + "#" + encodeURIComponent(texto);
    var janela = window.open(endereco, "_blank");
    if (!janela) {
      // Se a janela não abrir, abre no Safari
      location.href = "x-safari-" + endereco;
    }
    return;
  }

  var temServiceWorker = "caches" in window && navigator.serviceWorker && navigator.serviceWorker.controller;

  if (temServiceWorker) {
    var resposta = new Response(texto, {
      headers: { "Content-Type": "text/calendar; charset=utf-8" }
    });
    caches.open("lembretes-ics").then(function (cache) {
      return cache.put("calendario.ics", resposta);
    }).then(function () {
      // O número no fim evita que o iPhone use um ficheiro antigo
      window.location.href = "calendario.ics?n=" + Date.now();
    });
    return;
  }

  // Sem service worker (por exemplo, no PC aberto como ficheiro): descarregar como antes
  var nomeFicheiro = (nome || "lembretes").replace(/[\\\/:*?"<>|]/g, "").trim() || "lembretes";
  var ligacao = document.createElement("a");
  ligacao.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(texto);
  ligacao.download = nomeFicheiro + ".ics";
  document.body.appendChild(ligacao);
  ligacao.click();
  ligacao.remove();
}


/* ---------- 12b. Períodos (com início e fim, ex.: estágio) ---------- */

// Cada período: { id, titulo, descricao, inicio: "AAAA-MM-DD", fim: "AAAA-MM-DD",
//                 avisos: [ { modo: "inicio" | "fim", dias: 1, hora: "21:00" } ],
//                 calendario: "nao" | "sim" | "alterado" }

// "4 jan" (junta o ano se não for o ano atual)
function textoDataCurta(data) {
  var texto = data.getDate() + " " + MESES[data.getMonth()];
  if (data.getFullYear() !== new Date().getFullYear()) {
    texto += " " + data.getFullYear();
  }
  return texto;
}

// "segunda, 4 jan 2027" (para as linhas do formulário)
function textoDataLonga(data) {
  return textoData(data) + " " + data.getFullYear();
}

// Quantos dias tem o período (contando o primeiro e o último)
function duracaoPeriodo(p) {
  return diferencaDias(lerData(p.inicio), lerData(p.fim)) + 1;
}

// Em que fase está: antes de começar, a decorrer ou terminado
function estadoPeriodo(p, agora) {
  var inicio = lerData(p.inicio);
  var fim = lerData(p.fim);
  var total = duracaoPeriodo(p);

  var ateComecar = diferencaDias(agora, inicio);
  if (ateComecar > 0) {
    return {
      fase: "antes",
      texto: ateComecar === 1 ? "Começa amanhã" : "Começa em " + ateComecar + " dias",
      percentagem: 0
    };
  }

  var ateAcabar = diferencaDias(agora, fim);
  if (ateAcabar >= 0) {
    var diaAtual = total - ateAcabar; // dia 1, dia 2, ...
    var texto = "Faltam " + ateAcabar + " dias";
    if (ateAcabar === 1) texto = "Falta 1 dia";
    if (ateAcabar === 0) texto = "Último dia";
    return {
      fase: "decorrer",
      texto: texto,
      diaAtual: diaAtual,
      percentagem: Math.round(diaAtual / total * 100)
    };
  }

  return { fase: "fim", texto: "Terminou", percentagem: 100 };
}

// Texto de um aviso de período
function textoAvisoPeriodo(aviso) {
  var antes = aviso.modo === "inicio" ? " antes de começar" : " antes de acabar";
  if (aviso.dias === 0) {
    return (aviso.modo === "inicio" ? "No 1.º dia" : "No último dia") + " às " + aviso.hora;
  }
  if (aviso.dias === 1) return "1 dia" + antes + " às " + aviso.hora;
  if (aviso.dias === 7) return "1 semana" + antes + " às " + aviso.hora;
  return aviso.dias + " dias" + antes + " às " + aviso.hora;
}

// Cartão de um período: título, datas, estado e barra de progresso
function criarCartaoPeriodo(p, agora) {
  var estado = estadoPeriodo(p, agora);
  var ponto = p.calendario !== "sim" ? '<span class="ponto-calendario"></span>' : "";
  var datas = textoDataCurta(lerData(p.inicio)) + " – " + textoDataCurta(lerData(p.fim));

  return '<div class="cartao-periodo fase-' + estado.fase + '" data-periodo="' + p.id + '">' +
    '<div class="periodo-titulo">' + ponto + seguro(p.titulo) + "</div>" +
    '<div class="periodo-linha">' +
      '<span class="periodo-datas">' + datas + "</span>" +
      '<span class="periodo-estado">' + estado.texto + "</span>" +
    "</div>" +
    '<div class="periodo-barra"><span style="width:' + estado.percentagem + '%"></span></div>' +
  "</div>";
}

// Ecrã Períodos: a decorrer, a seguir e terminados
function mostrarPeriodos() {
  var agora = new Date();
  var lista = document.getElementById("lista-periodos");

  if (dados.periodos.length === 0) {
    lista.innerHTML = '<p class="vazio">Ainda não tens períodos.<br>Toca em + para criar.</p>';
    return;
  }

  var grupos = [
    { nome: "A decorrer", fase: "decorrer", itens: [] },
    { nome: "A seguir", fase: "antes", itens: [] },
    { nome: "Terminados", fase: "fim", itens: [] }
  ];
  for (var i = 0; i < dados.periodos.length; i++) {
    var fase = estadoPeriodo(dados.periodos[i], agora).fase;
    for (var g = 0; g < grupos.length; g++) {
      if (grupos[g].fase === fase) grupos[g].itens.push(dados.periodos[i]);
    }
  }

  // Ordem: a decorrer pelo que acaba primeiro, a seguir pelo que começa primeiro,
  // terminados do mais recente para o mais antigo
  grupos[0].itens.sort(function (a, b) { return lerData(a.fim) - lerData(b.fim); });
  grupos[1].itens.sort(function (a, b) { return lerData(a.inicio) - lerData(b.inicio); });
  grupos[2].itens.sort(function (a, b) { return lerData(b.fim) - lerData(a.fim); });

  var html = "";
  for (var k = 0; k < grupos.length; k++) {
    if (grupos[k].itens.length === 0) continue;
    html += '<div class="grupo-titulo">' + grupos[k].nome + "</div>";
    html += '<div class="grupo">';
    for (var j = 0; j < grupos[k].itens.length; j++) {
      html += criarCartaoPeriodo(grupos[k].itens[j], agora);
    }
    html += "</div>";
  }
  lista.innerHTML = html;
}

// Períodos que estão a decorrer num dia
function periodosDoDia(dia) {
  return dados.periodos.filter(function (p) {
    return dia >= lerData(p.inicio) && dia <= lerData(p.fim);
  });
}

// Faixa por baixo dos dias que estão dentro de um período (separador Calendário)
function faixaDoPeriodo(dia) {
  var periodos = periodosDoDia(dia);
  if (periodos.length === 0) {
    return "";
  }
  var classes = "cal-faixa";
  var texto = dataParaTexto(dia);
  for (var i = 0; i < periodos.length; i++) {
    if (periodos[i].inicio === texto) classes += " inicio";
    if (periodos[i].fim === texto) classes += " fim";
  }
  return '<span class="' + classes + '"></span>';
}

// Tocar num período (no ecrã Períodos) abre-o
document.getElementById("lista-periodos").addEventListener("click", function (e) {
  var cartao = e.target.closest(".cartao-periodo");
  if (cartao) {
    abrirPeriodo(cartao.getAttribute("data-periodo"));
  }
});

// Novo período: começa hoje e acaba daqui a uma semana
document.getElementById("botao-novo-periodo").addEventListener("click", function () {
  var hoje = new Date();
  idEmEdicao = null;
  tipoEmEdicao = "periodo";
  rascunho = {
    id: "",
    titulo: "",
    descricao: "",
    inicio: dataParaTexto(hoje),
    fim: dataParaTexto(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 7)),
    avisos: [],
    calendario: "nao"
  };
  mostrarFormularioPeriodo();
  abrirFolha();
});

function abrirPeriodo(id) {
  for (var i = 0; i < dados.periodos.length; i++) {
    if (dados.periodos[i].id === id) {
      idEmEdicao = id;
      tipoEmEdicao = "periodo";
      rascunho = JSON.parse(JSON.stringify(dados.periodos[i])); // cópia
      mostrarDetalhePeriodo();
      abrirFolha();
      return;
    }
  }
}

// Ver o período: título, datas, estado e descrição, com Editar e Apagar
function mostrarDetalhePeriodo() {
  contextoFolha = "detalhe-periodo";
  var p = rascunho;
  var estado = estadoPeriodo(p, new Date());
  var total = duracaoPeriodo(p);

  var quando = textoDataCurta(lerData(p.inicio)) + " – " + textoDataCurta(lerData(p.fim)) +
    " · " + total + (total === 1 ? " dia" : " dias");
  var situacao = estado.texto;
  if (estado.fase === "decorrer") {
    situacao += " · dia " + estado.diaAtual + " de " + total;
  }

  var html = '<div class="detalhe-titulo">' + seguro(p.titulo) + "</div>";
  html += '<div class="detalhe-quando">' + quando + "</div>";
  html += '<div class="detalhe-estado">' + situacao + "</div>";
  html += '<div class="periodo-barra grande"><span style="width:' + estado.percentagem + '%"></span></div>';
  if (p.descricao) {
    html += '<div class="detalhe-descricao">' + seguro(p.descricao) + "</div>";
  } else {
    html += '<div class="detalhe-descricao vazia">Sem descrição</div>';
  }

  var rodape = '<div class="botoes-detalhe">' +
    '<button class="botao-principal" data-acao="editar">Editar</button>' +
    '<button class="botao-calendario" data-acao="apagar">Apagar</button>' +
  "</div>";

  porNaFolha(html, rodape);
  folha.classList.add("folha-curta");
}

// Formulário do período
function mostrarFormularioPeriodo() {
  contextoFolha = "periodo";
  var p = rascunho;
  var html = "";
  html += '<div class="folha-titulo">' + (idEmEdicao ? "Editar período" : "Novo período") + "</div>";
  html += '<input class="campo" id="campo-titulo" type="text" placeholder="Título" maxlength="80">';
  html += '<textarea class="campo" id="campo-descricao" placeholder="Descrição (opcional)" maxlength="300"></textarea>';

  html += '<div class="seccao-titulo">Quando</div>';
  html += '<div class="linhas">';
  html += linha("Início", textoDataLonga(lerData(p.inicio)), "p-inicio");
  html += linha("Fim", textoDataLonga(lerData(p.fim)), "p-fim");
  html += "</div>";

  html += '<div class="seccao-titulo">Avisos</div>';
  html += '<div class="linhas">';
  for (var i = 0; i < p.avisos.length; i++) {
    html += '<button class="linha" data-acao="p-tirar-aviso" data-i="' + i + '">' +
      '<span class="linha-nome">' + textoAvisoPeriodo(p.avisos[i]) + "</span>" + ICONES.tirar + "</button>";
  }
  html += '<button class="linha acao" data-acao="p-novo-aviso">Adicionar aviso</button>';
  html += "</div>";

  var textoCal = "Guardar e adicionar ao Calendário";
  if (p.calendario === "sim") textoCal = "Adicionar outra vez ao Calendário";
  if (p.calendario === "alterado") textoCal = "Atualizar no Calendário";
  var rodape = '<button class="botao-principal" data-acao="p-guardar">Guardar</button>';
  rodape += '<button class="botao-calendario" data-acao="p-calendario">' + textoCal + "</button>";

  porNaFolha(html, rodape);
  document.getElementById("campo-titulo").value = p.titulo;
  document.getElementById("campo-descricao").value = p.descricao;
}

// Escolher um aviso para o período
function mostrarEscolhaAvisoPeriodo() {
  contextoFolha = "periodo";
  var html = topoEscolha("Novo aviso");
  var dias = [0, 1, 2, 7];

  html += '<div class="seccao-titulo">Antes de começar</div><div class="grelha dois">';
  var nomesInicio = ["No 1.º dia", "1 dia antes", "2 dias antes", "1 semana antes"];
  for (var i = 0; i < dias.length; i++) {
    html += '<button class="opcao" data-acao="p-aviso" data-modo="inicio" data-dias="' + dias[i] + '">' + nomesInicio[i] + "</button>";
  }
  html += "</div>";

  html += '<div class="seccao-titulo">Antes de acabar</div><div class="grelha dois">';
  var nomesFim = ["No último dia", "1 dia antes", "2 dias antes", "1 semana antes"];
  for (var j = 0; j < dias.length; j++) {
    html += '<button class="opcao" data-acao="p-aviso" data-modo="fim" data-dias="' + dias[j] + '">' + nomesFim[j] + "</button>";
  }
  html += "</div>";

  porNaFolha(html);
}

// O que conta para o Calendário (se mudar, o período no Calendário fica desatualizado)
function partesDoPeriodo(p) {
  return JSON.stringify([p.titulo, p.descricao, p.inicio, p.fim, p.avisos]);
}

function guardarPeriodo(paraCalendario) {
  rascunho.titulo = rascunho.titulo.trim();
  rascunho.descricao = rascunho.descricao.trim();

  if (rascunho.titulo === "") {
    var campo = document.getElementById("campo-titulo");
    campo.classList.remove("erro");
    void campo.offsetWidth;
    campo.classList.add("erro");
    return;
  }

  if (idEmEdicao) {
    for (var i = 0; i < dados.periodos.length; i++) {
      if (dados.periodos[i].id === idEmEdicao) {
        if (dados.periodos[i].calendario === "sim" && partesDoPeriodo(dados.periodos[i]) !== partesDoPeriodo(rascunho)) {
          rascunho.calendario = "alterado";
        }
        dados.periodos[i] = rascunho;
      }
    }
  } else {
    rascunho.id = "p" + Date.now().toString(36);
    dados.periodos.push(rascunho);
  }

  if (paraCalendario) {
    descarregarIcs([rascunho], rascunho.titulo);
    rascunho.calendario = "sim";
  }

  guardarDados();
  atualizarEcras();
  fecharFolha();
}

// Toques dentro da folha que são dos períodos
folha.addEventListener("click", function (e) {
  var botao = e.target.closest("[data-acao]");
  if (!botao) return;
  var acao = botao.getAttribute("data-acao");

  if (acao === "p-guardar") guardarPeriodo(false);
  if (acao === "p-calendario") guardarPeriodo(true);

  if (acao === "p-inicio") {
    escolherData("Início", rascunho.inicio, function (valor) {
      rascunho.inicio = valor;
      // O fim não pode ser antes do início
      if (lerData(rascunho.fim) < lerData(valor)) rascunho.fim = valor;
      mostrarFormularioPeriodo();
    });
  }
  if (acao === "p-fim") {
    escolherData("Fim", rascunho.fim, function (valor) {
      rascunho.fim = valor;
      if (lerData(valor) < lerData(rascunho.inicio)) rascunho.inicio = valor;
      mostrarFormularioPeriodo();
    });
  }

  if (acao === "p-novo-aviso") mostrarEscolhaAvisoPeriodo();
  if (acao === "p-tirar-aviso") {
    rascunho.avisos.splice(Number(botao.getAttribute("data-i")), 1);
    mostrarFormularioPeriodo();
  }
  if (acao === "p-aviso") {
    var modo = botao.getAttribute("data-modo");
    var nDias = Number(botao.getAttribute("data-dias"));
    escolherHora("Hora do aviso", "09:00", false, function (valor) {
      var novo = { modo: modo, dias: nDias, hora: valor };
      var repetido = rascunho.avisos.some(function (a) { return textoAvisoPeriodo(a) === textoAvisoPeriodo(novo); });
      if (!repetido) rascunho.avisos.push(novo);
      mostrarFormularioPeriodo();
    });
  }
});

// Linhas do .ics de um período: evento de dia inteiro do início ao fim, com os avisos
function periodoIcs(p) {
  var inicio = lerData(p.inicio);
  var fim = lerData(p.fim);
  var depoisDoFim = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate() + 1);
  var agora = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  var diasAteFim = diferencaDias(inicio, fim);

  var linhas = [
    "BEGIN:VEVENT",
    "UID:periodo-" + p.id + "@lembretes",
    "DTSTAMP:" + agora,
    "SUMMARY:" + textoIcs(p.titulo),
    "DTSTART;VALUE=DATE:" + dataIcs(inicio, false),
    "DTEND;VALUE=DATE:" + dataIcs(depoisDoFim, false)
  ];
  if (p.descricao) {
    linhas.push("DESCRIPTION:" + textoIcs(p.descricao));
  }

  for (var i = 0; i < p.avisos.length; i++) {
    var aviso = p.avisos[i];
    var h = aviso.hora.split(":");
    var minutosNoDia = Number(h[0]) * 60 + Number(h[1]);
    // Contado a partir da meia-noite do primeiro dia
    var diaDoAviso = aviso.modo === "inicio" ? -aviso.dias : diasAteFim - aviso.dias;
    linhas.push("BEGIN:VALARM");
    linhas.push("ACTION:DISPLAY");
    linhas.push("DESCRIPTION:" + textoIcs(p.titulo));
    linhas.push("TRIGGER:" + duracaoIcs(diaDoAviso * 1440 + minutosNoDia));
    linhas.push("END:VALARM");
  }

  linhas.push("END:VEVENT");
  return linhas;
}


/* ---------- 13. Ecrã Definições ---------- */

var ICONE_SETA = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';

// Itens que ainda não estão no Calendário (novos ou alterados)
function itensPorAdicionar() {
  var eventos = dados.itens.filter(function (item) {
    return item.calendario !== "sim";
  });
  var periodos = dados.periodos.filter(function (p) {
    return p.calendario !== "sim";
  });
  return eventos.concat(periodos);
}

function mostrarDefinicoes() {
  var falta = itensPorAdicionar().length;
  var textoFalta = falta === 0 ? "Tudo adicionado" : falta === 1 ? "1 por adicionar" : falta + " por adicionar";

  var html = "";
  html += '<div class="seccao-titulo">Calendário do iPhone</div>';
  html += '<div class="linhas">';
  html += '<button class="linha" data-def="tudo-calendario">' +
    '<span class="linha-nome">Adicionar tudo</span>' +
    '<span class="linha-valor">' + textoFalta + "</span></button>";
  html += "</div>";

  var geral = dados.definicoes.avisoGeral;
  html += '<div class="seccao-titulo">Aviso geral</div>';
  html += '<div class="linhas">';
  html += '<button class="linha" data-def="aviso-geral">' +
    '<span class="linha-nome">Aviso</span>' +
    '<span class="linha-valor">' + (geral ? textoAviso(geral) : "Desligado") + "</span></button>";
  html += "</div>";

  html += '<div class="seccao-titulo">Cópia de segurança</div>';
  html += '<div class="linhas">';
  html += '<button class="linha" data-def="exportar">' +
    '<span class="linha-nome">Exportar cópia</span>' +
    '<span class="linha-valor">' + dados.itens.length + (dados.itens.length === 1 ? " evento" : " eventos") + "</span></button>";
  html += '<button class="linha" data-def="importar">' +
    '<span class="linha-nome">Importar cópia</span>' + ICONE_SETA + "</button>";
  html += "</div>";

  document.getElementById("lista-definicoes").innerHTML = html;
}

// Exportar a cópia: no iPhone abre o menu Partilhar (com "Guardar em Ficheiros"),
// porque na app instalada o iPhone ignora os ficheiros descarregados.
// Onde não houver menu Partilhar (por exemplo, no PC), descarrega o ficheiro.
function exportarCopia(texto, nome) {
  var ficheiro = null;
  try {
    ficheiro = new File([texto], nome, { type: "application/json" });
  } catch (erro) {
    ficheiro = null;
  }

  if (ficheiro && navigator.canShare && navigator.canShare({ files: [ficheiro] })) {
    navigator.share({ files: [ficheiro], title: "Cópia dos Lembretes" }).catch(function () {
      // Fechar o menu sem escolher nada não é um erro: não se faz nada
    });
    return;
  }
  descarregarTexto(texto, nome, "application/json");
}

// Descarregar um ficheiro de texto (igual ao .ics)
function descarregarTexto(texto, nomeFicheiro, tipo) {
  var ligacao = document.createElement("a");
  ligacao.href = "data:" + tipo + ";charset=utf-8," + encodeURIComponent(texto);
  ligacao.download = nomeFicheiro;
  document.body.appendChild(ligacao);
  ligacao.click();
  ligacao.remove();
}

// Toques nas linhas das Definições
document.getElementById("lista-definicoes").addEventListener("click", function (e) {
  var linhaDef = e.target.closest("[data-def]");
  if (!linhaDef) {
    return;
  }
  var acao = linhaDef.getAttribute("data-def");

  // Um só ficheiro com tudo o que falta; ficam todos marcados como adicionados
  if (acao === "tudo-calendario") {
    var falta = itensPorAdicionar();
    if (falta.length === 0) {
      return;
    }
    descarregarIcs(falta, "lembretes");
    for (var i = 0; i < falta.length; i++) {
      falta[i].calendario = "sim";
    }
    guardarDados();
    atualizarEcras();
  }

  // Cópia: o ficheiro leva a data de hoje no nome
  if (acao === "exportar") {
    var nome = "lembretes-copia-" + dataParaTexto(new Date()) + ".json";
    exportarCopia(JSON.stringify(dados, null, 2), nome);
  }

  if (acao === "importar") {
    document.getElementById("ficheiro-copia").click();
  }

  if (acao === "aviso-geral") {
    mostrarEscolhaAvisoGeral();
    abrirFolha();
  }
});

// Onde a folha foi aberta: "formulario" ou "aviso-geral" (para a seta de voltar)
var contextoFolha = "formulario";

// Folha para escolher o aviso geral
function mostrarEscolhaAvisoGeral() {
  contextoFolha = "aviso-geral";
  var geral = dados.definicoes.avisoGeral;
  var html = '<div class="folha-titulo">Aviso geral</div>';
  html += '<p class="texto-folha">Um aviso que todos os eventos têm, além dos seus.</p>';
  html += '<div class="grelha dois">';
  html += '<button class="opcao' + (!geral ? " escolhido" : "") + '" data-acao="geral-desligar">Desligado</button>';
  var dias = [0, 1, 2];
  var nomes = ["No dia", "1 dia antes", "2 dias antes"];
  for (var i = 0; i < dias.length; i++) {
    var escolhido = geral && geral.dias === dias[i] ? " escolhido" : "";
    html += '<button class="opcao' + escolhido + '" data-acao="geral-dia" data-dias="' + dias[i] + '">' + nomes[i] + "</button>";
  }
  html += "</div>";
  porNaFolha(html);
  folha.classList.add("folha-curta"); // folha mais baixa: tem pouco conteúdo
}

// Guardar o aviso geral. Os eventos que já estavam no Calendário ficam por atualizar.
function definirAvisoGeral(aviso) {
  var antes = JSON.stringify(dados.definicoes.avisoGeral || null);
  dados.definicoes.avisoGeral = aviso;
  if (antes !== JSON.stringify(aviso)) {
    for (var i = 0; i < dados.itens.length; i++) {
      if (dados.itens[i].calendario === "sim") {
        dados.itens[i].calendario = "alterado";
      }
    }
  }
  guardarDados();
  atualizarEcras();
  fecharFolha();
}

// Ler a cópia escolhida
var copiaLida = null;

document.getElementById("ficheiro-copia").addEventListener("change", function () {
  var ficheiro = this.files[0];
  this.value = ""; // para se poder escolher o mesmo ficheiro outra vez
  if (!ficheiro) {
    return;
  }
  var leitor = new FileReader();
  leitor.onload = function () {
    copiaLida = null;
    try {
      var conteudo = JSON.parse(leitor.result);
      if (conteudo && Array.isArray(conteudo.itens)) {
        copiaLida = conteudo;
      }
    } catch (erro) {
      // fica null: não é uma cópia válida
    }
    mostrarConfirmarImportacao();
  };
  leitor.readAsText(ficheiro);
});

// Folha a confirmar a importação (tocar fora cancela)
function mostrarConfirmarImportacao() {
  var html = '<div class="folha-titulo">Importar cópia</div>';
  var rodape = "";
  if (!copiaLida) {
    html += '<p class="texto-folha">Este ficheiro não é uma cópia da app Lembretes.</p>';
  } else {
    var n = copiaLida.itens.length;
    html += '<p class="texto-folha">A cópia tem <b>' + n + (n === 1 ? " evento" : " eventos") + "</b>.</p>";
    html += '<p class="texto-folha">Tudo o que está agora na app (' + dados.itens.length +
      (dados.itens.length === 1 ? " evento" : " eventos") + ") é substituído pela cópia.</p>";
    rodape = '<button class="botao-principal" data-acao="confirmar-importar">Importar e substituir</button>';
  }
  porNaFolha(html, rodape);
  folha.classList.add("folha-curta");
  abrirFolha();
}

function importarCopia() {
  if (!copiaLida) {
    return;
  }
  dados = copiaLida;
  if (!dados.definicoes) {
    dados.definicoes = {};
  }
  if (!dados.periodos) {
    dados.periodos = [];
  }
  // Garantir que cada item tem tudo o que a app precisa
  for (var i = 0; i < dados.itens.length; i++) {
    var item = dados.itens[i];
    if (!item.repetir) item.repetir = { tipo: "nao", dias: [] };
    if (!item.avisos) item.avisos = [];
    if (!item.concluidos) item.concluidos = [];
    if (!item.descricao) item.descricao = "";
    if (!item.hora) item.hora = "";
    if (!item.calendario) item.calendario = "nao";
  }
  copiaLida = null;
  guardarDados();
  atualizarEcras();
  fecharFolha();
}


/* ---------- 14. Arranque ---------- */

atualizarEcras();

// Atualizar os "em X min" de minuto a minuto
// (a grelha do calendário não é refeita, para o dia escolhido não "saltar" a cada minuto)
setInterval(function () {
  mostrarProximos();
  mostrarDiaEscolhido();
}, 60000);

// Entrada suave dos cartões ao abrir a app
animarEntrada(document.getElementById("lista-proximos"));

// Service worker (para funcionar sem internet e para abrir os .ics)
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js");
}

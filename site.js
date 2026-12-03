(function () {
  var R = window.ROTA || {};
  var tem = function (v) { return v != null && String(v).trim() && String(v).trim().toUpperCase() !== "PENDENTE"; };
  var soNum = function (t) { var n = String(t || "").replace(/\D/g, ""); return n && n.length <= 11 ? "55" + n : n; };
  var zap = tem(R.whatsapp) ? soNum(R.whatsapp) : "";
  var linkZap = function (msg, numero) { return "https://wa.me/" + (numero || zap) + "?text=" + encodeURIComponent(msg); };
  var OLA = "Olá! Vim pelo site da Rota Agro Corretora.";

  // ---------- dados que o painel publica (publicado.js), sempre a versão mais nova ----------
  var s = document.createElement("script");
  s.src = "publicado.js?t=" + Date.now();
  s.onload = s.onerror = function () { desenhar(window.ROTA_PUB || {}); };
  document.head.appendChild(s);

  // Sem cotação da Rota lançada no painel: mostra a referência de mercado mais próxima (robô de preços)
  function referenciaRegional(produto) {
    var m = window.ROTA_MERCADO; if (!m) return null;
    var f = m.fisico || {}, lista = produto === "Soja" ? f.soja_pracas : produto === "Milho" ? f.milho_pracas : null;
    var perto = (lista || []).filter(function (x) { return /Rio Verde|Jataí/.test(x.praca); })[0];
    var ind = (f.indicadores || []).filter(function (x) { return x.produto === produto; })[0];
    var r = perto ? { v: perto.valor, rot: "ref. " + perto.praca } : ind ? { v: ind.valor, rot: "ref. CEPEA " + ind.praca.replace("Porto de ", "") } : null;
    return r && { valor: "R$ " + Number(r.v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), rot: r.rot };
  }
  function desenhar(P) {
    var cotacoes = P.cotacoes && P.cotacoes.length ? P.cotacoes : R.cotacoes || [];
    var data = P.cotacoesAtualizadasEm || R.cotacoesAtualizadasEm;
    var lotes = (P.lotes || R.lotes || []).filter(function (l) { return l.situacao !== "oculto"; });

    // cotações, praça por praça
    window.ROTA_COTACOES = cotacoes;
    var pracas = [];
    cotacoes.forEach(function (c) { if (c.praca && pracas.indexOf(c.praca) < 0) pracas.push(c.praca); });
    var chips = document.getElementById("pracas");
    chips.innerHTML = pracas.map(function (p, i) { return '<button type="button" role="tab" class="praca' + (i ? "" : " ativa") + '" data-p="' + esc(p) + '">' + esc(p) + "</button>"; }).join("");
    chips.querySelectorAll(".praca").forEach(function (b) { b.onclick = function () { mostrarPraca(b.dataset.p); }; });
    function mostrarPraca(praca) {
      chips.querySelectorAll(".praca").forEach(function (b) { b.classList.toggle("ativa", b.dataset.p === praca); });
      var caixa = document.getElementById("cot-linhas"); caixa.innerHTML = "";
      cotacoes.filter(function (c) { return !praca || c.praca === praca; }).forEach(function (c) {
        var d = document.createElement("div");
        d.className = "tabela__linha"; d.setAttribute("role", "row");
        var ref = tem(c.valor) ? null : referenciaRegional(c.produto);
        var preco = tem(c.valor)
          ? '<span class="tabela__preco" role="cell">' + esc(c.valor) + "</span>"
          : ref ? '<span class="tabela__preco tabela__preco--ref" role="cell">' + ref.valor + "<small>" + esc(ref.rot) + "</small></span>"
          : '<span class="tabela__preco--consulta" role="cell">sob consulta</span>';
        d.innerHTML = '<span class="tabela__produto" role="cell">' + esc(c.produto) + "<small>" + esc(c.unidade || "") + "</small></span>" +
          '<span class="tabela__praca" role="cell">' + esc(c.praca || "") + "</span>" + preco;
        caixa.appendChild(d);
      });
    }
    window.mostrarPraca = mostrarPraca;
    mostrarPraca(pracas[0]);
    function rotuloData() {
      var m = window.ROTA_MERCADO, ind = m && ((m.fisico || {}).indicadores || [])[0];
      document.getElementById("cot-data").textContent = tem(data) ? data : ind ? "referência de mercado de " + ind.data : "sob consulta";
    }
    rotuloData();
    window.addEventListener("rota:mercado", function () { var at = chips.querySelector(".praca.ativa"); mostrarPraca(at ? at.dataset.p : pracas[0]); rotuloData(); });
    window.dispatchEvent(new CustomEvent("rota:cotacoes", { detail: cotacoes }));

    // oportunidades
    var box = document.getElementById("lotes"); box.innerHTML = "";
    lotes.sort(function (a, b) { return (a.situacao === "fechado") - (b.situacao === "fechado"); });
    if (!lotes.length) {
      box.innerHTML = '<div class="lotes__vazio"><h3>Tem grão para vender ou precisa comprar?</h3>' +
        "<p>Conte para a nossa mesa. Seu lote entra no radar de quem está comprando na região.</p>" +
        '<a class="botao" href="' + (zap ? linkZap("Olá! Quero colocar um lote no radar da Rota.") : "#negocio") + '"' + (zap ? ' target="_blank" rel="noopener"' : "") + ">Quero ofertar meu lote</a></div>";
    }
    lotes.forEach(function (l) {
      var fechado = l.situacao === "fechado";
      var compra = l.tipo === "compro";
      var a = document.createElement("article");
      a.className = "lote" + (fechado ? " lote--fechado" : "");
      var linhas = [["Local", l.local], ["Entrega", l.entrega], ["Preço", tem(l.preco) ? l.preco : "a combinar"], ["Obs.", l.obs]]
        .filter(function (x) { return tem(x[1]); })
        .map(function (x) { return "<dt>" + x[0] + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("");
      var msg = "Olá! Tenho interesse no lote de " + l.produto + (l.quantidade ? " (" + l.quantidade + ")" : "") + " que vi no site da Rota.";
      a.innerHTML = (fechado ? '<span class="lote__carimbo">Negócio fechado</span>' : "") +
        '<div class="lote__topo"><span class="lote__tipo' + (compra ? " lote__tipo--compra" : "") + '">' + (compra ? "Compro" : "Vendo") + "</span>" +
        '<span class="lote__mod">' + esc(l.modalidade || "") + "</span></div>" +
        "<h3>" + esc(l.produto || "") + "</h3>" +
        (l.quantidade ? '<span class="lote__qtd">' + esc(l.quantidade) + "</span>" : "") +
        (linhas ? "<dl>" + linhas + "</dl>" : "") +
        '<a class="botao" href="' + (zap ? linkZap(msg) : "#negocio") + '"' + (zap ? ' target="_blank" rel="noopener"' : "") + ">Tenho interesse</a>";
      box.appendChild(a);
      observar(a);
    });
  }

  // botões de WhatsApp
  document.querySelectorAll(".js-zap").forEach(function (a) {
    if (!zap) return;
    a.href = linkZap(a.dataset.msg || OLA);
    a.target = "_blank"; a.rel = "noopener";
  });

  // anos de casa
  if (R.fundacao) {
    var anos = Math.floor((Date.now() - new Date(R.fundacao + "T12:00:00")) / 31557600000);
    if (anos >= 1) { document.getElementById("anos-casa").textContent = "+" + anos; var un = document.getElementById("anos-un"); if (un) un.textContent = anos === 1 ? "ano" : "anos"; var ca = document.getElementById("conf-anos"); if (ca) ca.textContent = "+" + anos; }
  }

  // equipe
  var eq = document.getElementById("equipe");
  (R.equipe || []).forEach(function (p) {
    var n = tem(p.whatsapp) ? soNum(p.whatsapp) : "";
    var a = document.createElement(n ? "a" : "div");
    a.className = "pessoa";
    if (n) { a.href = linkZap(OLA, n); a.target = "_blank"; a.rel = "noopener"; }
    a.innerHTML = "<b>" + esc(p.nome) + "</b><span>" + esc(p.cargo || "") + "</span>" + (n ? "<i>WhatsApp " + fone(p.whatsapp) + "</i>" : "");
    eq.appendChild(a);
  });

  // contatos (só os preenchidos)
  var lista = document.getElementById("contatos");
  var add = function (rot, txt, href) {
    if (!tem(txt)) return;
    var li = document.createElement("li");
    li.innerHTML = "<span>" + rot + "</span>" + (href ? '<a href="' + href + '" target="_blank" rel="noopener">' + esc(txt) + "</a>" : esc(txt));
    lista.appendChild(li);
  };
  add("WhatsApp", zap ? fone(R.whatsapp) : "", zap ? linkZap(OLA) : "");
  add("Escritório", R.telefoneFixo, tem(R.telefoneFixo) ? "tel:+" + soNum(R.telefoneFixo) : "");
  add("E-mail", R.email, tem(R.email) ? "mailto:" + R.email : "");
  add("Instagram", tem(R.instagram) ? "@" + R.instagram : "", tem(R.instagram) ? "https://instagram.com/" + R.instagram : "");
  add("Endereço", R.endereco);
  add("Atendemos", R.regiao);
  if (tem(R.cidade)) document.getElementById("rodape-cidade").textContent = R.cidade;
  if (R.credito && tem(R.credito.nome)) {
    var cr = document.getElementById("credito");
    cr.innerHTML = esc(R.credito.texto || "Tecnologia") + ": " + (R.credito.link ? '<a href="' + esc(R.credito.link) + '" target="_blank" rel="noopener">' + esc(R.credito.nome) + "</a>" : "<b>" + esc(R.credito.nome) + "</b>") + "<br>";
  }
  document.getElementById("ano").textContent = new Date().getFullYear();

  // formulário → mensagem pronta no WhatsApp (e um registro para o painel, neste aparelho)
  var form = document.getElementById("form-negocio");
  var aviso = document.getElementById("form-aviso");
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = new FormData(form);
    var nome = (f.get("nome") || "").trim();
    var campoNome = form.querySelector('[name="nome"]').closest(".campo");
    if (!nome) { campoNome.classList.add("erro"); form.nome.focus(); return; }
    campoNome.classList.remove("erro");
    var msg = "Olá! Sou " + nome + " e quero " + f.get("tipo").toUpperCase() + " pela plataforma Rota.\n" +
      "• Produto: " + f.get("produto") + "\n" +
      (f.get("qtd") ? "• Quantidade: " + f.get("qtd") + "\n" : "") +
      (f.get("local") ? "• Local: " + f.get("local") + "\n" : "") +
      "• Quando: " + f.get("quando") +
      (f.get("obs") ? "\n• Obs.: " + f.get("obs") : "") +
      (f.get("fone") ? "\n• WhatsApp: " + f.get("fone") : "") +
      "\n\n#ROTA " + Date.now().toString(36).toUpperCase();
    if (zap) { window.open(linkZap(msg), "_blank", "noopener"); aviso.hidden = true; }
    else { aviso.textContent = "O WhatsApp da corretora ainda não foi cadastrado no site."; aviso.hidden = false; }
  });

  // menu do celular
  var hamb = document.getElementById("hamb"), menu = document.getElementById("menu");
  hamb.onclick = function () { var ab = menu.classList.toggle("aberto"); hamb.setAttribute("aria-expanded", ab); document.body.classList.toggle("menu-aberto", ab); };
  menu.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", function () { menu.classList.remove("aberto"); hamb.setAttribute("aria-expanded", "false"); document.body.classList.remove("menu-aberto"); }); });

  // topo sólido ao rolar + leve paralaxe nos morros
  var topo = document.getElementById("topo");
  var morros = document.querySelectorAll(".morro");
  var calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var rolar = function () {
    var y = window.scrollY;
    topo.classList.toggle("solido", y > 40);
    if (!calmo && y < window.innerHeight) morros.forEach(function (m, i) { m.style.transform = "translateY(" + (y * (0.06 + i * 0.05)) + "px)"; });
  };
  window.addEventListener("scroll", rolar, { passive: true }); rolar();

  // revelar ao rolar
  var obs = new IntersectionObserver(function (es) {
    es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("visivel"); obs.unobserve(en.target); } });
  }, { threshold: 0.12 });
  var n = 0;
  function observar(el) { el.classList.add("revelar"); el.style.transitionDelay = (n++ % 4) * 0.08 + "s"; obs.observe(el); }
  document.querySelectorAll(".revelar").forEach(observar);

  function fone(t) { var d = String(t).replace(/\D/g, ""); return d.length === 11 ? "(" + d.slice(0, 2) + ") " + d[2] + " " + d.slice(3, 7) + "-" + d.slice(7) : t; }
  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
})();

// Foto do Emanuel no início: o chapéu fica na altura da linha "Seu grão" (só em tela larga)
(function () {
  var fig = document.querySelector(".abertura__dono--lavoura"), h1 = document.querySelector(".abertura h1"), sec = document.querySelector(".abertura");
  if (!fig || !h1 || !sec) return;
  function alinhar() {
    if (window.innerWidth <= 960) { fig.style.top = ""; fig.style.bottom = ""; return; }
    var img = fig.querySelector("img"), alt = img.getBoundingClientRect().height || fig.getBoundingClientRect().height;
    var topo = h1.getBoundingClientRect().top - sec.getBoundingClientRect().top;
    fig.style.bottom = "auto";
    fig.style.top = Math.max(70, topo - alt * 0.075) + "px"; // o chapéu começa a ~7,5% da altura da foto
  }
  window.addEventListener("resize", alinhar);
  window.addEventListener("load", alinhar);
  if (document.fonts) document.fonts.ready.then(alinhar);
  alinhar();
})();

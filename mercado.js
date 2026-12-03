// Mercado ao vivo: faixa de cotações no topo, dólar (AwesomeAPI), Chicago/B3 (TradingView) e mapa de atuação.
(function () {
  var R = window.ROTA || {};
  var tem = function (v) { return v != null && String(v).trim() && String(v).trim().toUpperCase() !== "PENDENTE"; };
  var esc = function (x) { return String(x).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var fmt = function (n, casas) { return Number(n).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }); };

  // ---------- faixa no topo ----------
  var moedas = [], locais = [], graos = [];
  function montarTicker() {
    var itens = graos.concat(moedas, locais);
    if (!itens.length) return;
    var html = itens.map(function (t) {
      return '<span class="tk' + (t.g ? " tk--grao" : "") + '"><em>' + esc(t.rot) + "</em><b>" + esc(t.val) + "</b>" + (t.var != null ? '<span class="' + (t.var >= 0 ? "sobe" : "desce") + '">' + (t.var >= 0 ? "▲ " : "▼ ") + fmt(Math.abs(t.var), 2) + "%</span>" : "") + "</span>";
    }).join("");
    var tr = document.getElementById("ticker");
    if (!tr) return;
    tr.innerHTML = html + html; // duas vezes, para o giro não ter emenda
    tr.style.animationDuration = Math.max(25, itens.length * 7) + "s";
  }
  window.addEventListener("rota:cotacoes", function (e) {
    var com = (e.detail || []).filter(function (c) { return tem(c.valor); });
    locais = com.length ? com.map(function (c) { return { rot: c.produto + " · " + (c.praca || ""), val: c.valor }; })
      : [{ rot: "Rota Agro Corretora", val: "Cotação por praça: peça a sua no WhatsApp" }];
    montarTicker();
  });

  // ---------- dólar e euro ao vivo ----------
  function buscarMoedas() {
    fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL", { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var u = j.USDBRL, e = j.EURBRL;
        moedas = [
          { rot: "Dólar comercial", val: "R$ " + fmt(u.bid, 4), var: parseFloat(u.pctChange) },
          { rot: "Euro", val: "R$ " + fmt(e.bid, 4), var: parseFloat(e.pctChange) }
        ];
        montarTicker();
        var v = parseFloat(u.pctChange);
        if (!document.getElementById("dolar-valor")) return;
        document.getElementById("dolar-valor").textContent = "R$ " + fmt(u.bid, 4);
        var dv = document.getElementById("dolar-var");
        dv.textContent = (v >= 0 ? "▲ " : "▼ ") + fmt(Math.abs(v), 2) + "% hoje";
        dv.className = "mercado__var " + (v >= 0 ? "sobe" : "desce");
        var d = new Date(Number(u.timestamp) * 1000);
        document.getElementById("dolar-hora").textContent = "Atualizado às " + d.toLocaleTimeString("pt-BR").slice(0, 5) + " · máx. R$ " + fmt(u.high, 4) + " · mín. R$ " + fmt(u.low, 4);
      })
      .catch(function () { var h = document.getElementById("dolar-hora"); if (h) h.textContent = "Sem conexão com a cotação agora."; });
  }
  buscarMoedas();
  setInterval(buscarMoedas, 60000);


  // ---------- mercado de grãos físico e futuro (mercado.json, gravado pelo robô de preços no GitHub) ----------
  var MG = null, abaG = "fisico";
  var sinal = function (v) { return v == null ? "" : '<span class="' + (v >= 0 ? "sobe" : "desce") + '">' + (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v), 2) + "%</span>"; };
  var preco = function (x) { return (/US\$/.test(x.unidade) ? "US$ " + fmt(x.valor, 2) : "R$ " + fmt(x.valor, 2)); };
  function buscarGraos() {
    fetch("mercado.json?t=" + Math.floor(Date.now() / 300000), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (m) {
        MG = m; window.ROTA_MERCADO = m;
        var f = m.fisico || {}, u = m.futuro || {};
        graos = [];
        (u.chicago_agora || []).forEach(function (x) { graos.push({ g: 1, rot: x.produto + " · Chicago", val: "US$ " + fmt(x.valor, 2) + "/bu", var: x.var }); });
        (f.indicadores || []).forEach(function (x) { graos.push({ g: 1, rot: x.produto + " físico · " + x.praca.replace("Porto de ", ""), val: preco(x) + "/sc", var: x.var }); });
        var b3 = (u.milho_b3 || [])[0]; if (b3) graos.push({ g: 1, rot: "Milho B3 · " + b3.contrato.replace("/20", "/"), val: "R$ " + fmt(b3.valor, 2) + "/sc", var: b3.var });
        montarTicker(); desenharGraos();
        window.dispatchEvent(new CustomEvent("rota:mercado", { detail: m }));
      })
      .catch(function () { var n = document.getElementById("graos-nota"); if (n && !MG) n.textContent = "O quadro do mercado volta assim que a conexão voltar."; });
  }
  function cartao(titulo, sub, linhas) {
    if (!linhas.length) return "";
    return '<div class="graos__cartao"><h3>' + esc(titulo) + "</h3><small>" + esc(sub) + "</small><table>" +
      linhas.map(function (l) { return "<tr><td>" + esc(l[0]) + "</td><td>" + l[1] + "</td><td>" + sinal(l[2]) + "</td></tr>"; }).join("") + "</table></div>";
  }
  function desenharGraos() {
    var box = document.getElementById("graos-grade"); if (!box || !MG) return;
    var f = MG.fisico || {}, u = MG.futuro || {}, h = "";
    if (abaG === "fisico") {
      var ind = f.indicadores || [];
      h += cartao("Indicadores CEPEA", "Preço de referência nacional, R$ por saca de 60 kg" + (ind[0] ? " · " + ind[0].data : ""),
        ind.map(function (x) { return [x.produto + " · " + x.praca, preco(x), x.var]; }));
      h += cartao("Soja nas praças", "Cooperativas e sindicatos, R$/saca", (f.soja_pracas || []).map(function (x) { return [x.praca, preco(x), x.var]; }));
      h += cartao("Milho nas praças", "Cooperativas e sindicatos, R$/saca", (f.milho_pracas || []).map(function (x) { return [x.praca, preco(x), x.var]; }));
      var loc = (window.ROTA_COTACOES || []).filter(function (c) { return tem(c.valor); });
      if (loc.length) h = cartao("Praças da Rota", "Cotação da mesa da Rota hoje", loc.map(function (c) { return [c.produto + " · " + c.praca, esc(c.valor), null]; })) + h;
    } else {
      h += cartao("Milho na B3", "Contratos futuros, R$ por saca de 60 kg", (u.milho_b3 || []).map(function (x) { return [x.contrato, preco(x), x.var]; }));
      [["soja_chicago", "Soja em Chicago"], ["milho_chicago", "Milho em Chicago"], ["trigo_chicago", "Trigo em Chicago"]].forEach(function (k) {
        h += cartao(k[1], "Contratos futuros, US$ por bushel", (u[k[0]] || []).map(function (x) { return [x.contrato, preco(x), x.var]; }));
      });
    }
    box.innerHTML = h || '<p class="graos__nota">Sem dados agora.</p>';
    var n = document.getElementById("graos-nota");
    if (n) n.textContent = "Atualizado em " + MG.atualizado.split(" ")[0].split("-").reverse().join("/") + " às " + MG.atualizado.split(" ")[1] +
      ". Fontes: " + (MG.fontes || []).join("; ") + ". Referência de mercado, não é oferta de compra.";
  }
  document.querySelectorAll(".graos__aba").forEach(function (b) {
    b.onclick = function () { abaG = b.dataset.g; document.querySelectorAll(".graos__aba").forEach(function (x) { x.classList.toggle("ativa", x === b); }); desenharGraos(); };
  });
  window.addEventListener("rota:cotacoes", function () { desenharGraos(); });
  buscarGraos();
  setInterval(buscarGraos, 300000);

  // ---------- Chicago e B3 (widget gratuito da TradingView), carregado só quando chega perto ----------
  var tvFeito = false;
  function carregarTV() {
    if (tvFeito) return; tvFeito = true;
    var box = document.getElementById("tv-mercado");
    box.innerHTML = '<div class="tradingview-widget-container__widget"></div>';
    var s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-market-quotes.js";
    s.async = true;
    s.textContent = JSON.stringify({
      width: "100%", height: 430, colorTheme: "light", isTransparent: true, locale: "br", showSymbolLogo: false,
      symbolsGroups: [
        { name: "Grãos", symbols: [
          { name: "CAPITALCOM:SOYBEAN", displayName: "Soja · Chicago (US$/bu)" },
          { name: "CAPITALCOM:CORN", displayName: "Milho · Chicago (US$/bu)" },
          { name: "CAPITALCOM:WHEAT", displayName: "Trigo · Chicago (US$/bu)" },
          { name: "BMFBOVESPA:CCM1!", displayName: "Milho · B3 (R$/sc)" },
          { name: "BMFBOVESPA:SJC1!", displayName: "Soja · B3 (US$/sc)" }
        ] },
        { name: "Moedas", symbols: [
          { name: "FX_IDC:USDBRL", displayName: "Dólar / Real" },
          { name: "FX_IDC:EURBRL", displayName: "Euro / Real" }
        ] }
      ]
    });
    box.appendChild(s);
  }

  // rota curva da cidade até a sede (como estrada), com o traço andando para Coromandel
  function desenharRota(c) {
    var M = window.ROTA_MAPA || {}, mapa = M.mapa || mapaAtual, sede = M.sede || sedeAtual;
    var pts = [], dx = sede.lng - c.lng, dy = sede.lat - c.lat, k = 0.18;
    var mx = (c.lng + sede.lng) / 2 - dy * k, my = (c.lat + sede.lat) / 2 + dx * k;
    for (var t = 0; t <= 1.0001; t += 0.05) {
      var u = 1 - t;
      pts.push([u * u * c.lat + 2 * u * t * my + t * t * sede.lat, u * u * c.lng + 2 * u * t * mx + t * t * sede.lng]);
    }
    L.polyline(pts, { color: "#0c140e", weight: 6, opacity: .35, lineCap: "round", interactive: false }).addTo(mapa);
    L.polyline(pts, { color: "#efbd2e", weight: 3, opacity: .95, dashArray: "10 9", lineCap: "round", className: "rota-linha", interactive: false }).addTo(mapa);
  }
  var mapaAtual = null, sedeAtual = null;

  // clientes e negócios fechados por cidade (da Plataforma Rota) entram no mapa sozinhos
  var semAcento = function (t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ \(.*\)$/, "").trim().toLowerCase(); };
  function lerNumeros() {
    var N = window.ROTA_NUVEM || {};
    if (N.url && N.chave) {
      return fetch(N.url.replace(/\/$/, "") + "/rest/v1/rpc/mapa_publico", { method: "POST", headers: { apikey: N.chave, Authorization: "Bearer " + N.chave, "Content-Type": "application/json" }, body: "{}" })
        .then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    }
    // modo demonstração: usa os dados de exemplo da plataforma neste aparelho
    try {
      var db = JSON.parse(localStorage.getItem("rota_plataforma_demo") || "null"); if (!db) return Promise.resolve([]);
      var t = {};
      db.perfis.filter(function (p) { return p.aprovado && !p.equipe && p.cidade; }).forEach(function (p) { var k = p.cidade; (t[k] = t[k] || { cidade: k, clientes: 0, negocios: 0, sacas: 0 }).clientes++; });
      db.ofertas.filter(function (o) { return o.situacao === "fechada" && o.cidade; }).forEach(function (o) { var k = o.cidade; (t[k] = t[k] || { cidade: k, clientes: 0, negocios: 0, sacas: 0 }).negocios++; t[k].sacas += Number(o.sacas) || 0; });
      return Promise.resolve(Object.keys(t).map(function (k) { return t[k]; }));
    } catch (e) { return Promise.resolve([]); }
  }
  function acharCoordenada(cidade) {
    var chave = "rota_geo_" + semAcento(cidade), salvo = localStorage.getItem(chave);
    if (salvo) return Promise.resolve(JSON.parse(salvo));
    return fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=" + encodeURIComponent(cidade + ", Minas Gerais"))
      .then(function (r) { return r.json(); })
      .then(function (j) { var g = j && j[0] ? { lat: +j[0].lat, lng: +j[0].lon } : null; if (g) localStorage.setItem(chave, JSON.stringify(g)); return g; })
      .catch(function () { return null; });
  }
  window.ROTA_NUMEROS = {};
  function numerosNoMapa() {
    var M = window.ROTA_MAPA; if (!M) return;
    lerNumeros().then(function (linhas) {
      var tot = { clientes: 0, negocios: 0 };
      (linhas || []).forEach(function (n) {
        tot.clientes += +n.clientes || 0; tot.negocios += +n.negocios || 0;
        window.ROTA_NUMEROS[semAcento(n.cidade)] = n;
        var ja = Object.keys(M.marcadores).filter(function (k) { return semAcento(k) === semAcento(n.cidade); })[0];
        if (ja) return;
        acharCoordenada(n.cidade).then(function (g) {
          if (!g || Math.abs(g.lat - M.sede.lat) > 6 || Math.abs(g.lng - M.sede.lng) > 6) return;
          var c = { cidade: n.cidade, lat: g.lat, lng: g.lng, nova: true };
          var m = L.marker([g.lat, g.lng], { icon: L.divIcon({ className: "", html: '<img class="pino-espiga pino-espiga--nova" src="img/pino-espiga.svg" alt="">', iconSize: [28, 36], iconAnchor: [14, 35] }) }).addTo(M.mapa);
          m.bindTooltip(c.cidade, { className: "rotulo-mapa", direction: "top", offset: [0, -30] });
          m.bindPopup(function () { return popupCidade(c); }, { className: "popup-rota", maxWidth: 300, minWidth: 250, autoPanPaddingTopLeft: [20, 20], autoPanPaddingBottomRight: [20, 20] });
          M.marcadores[c.cidade] = m; desenharRota(c);
          var li = document.createElement("li"); li.textContent = c.cidade; li.onclick = function () { M.mapa.flyTo([c.lat, c.lng], 9, { duration: .8 }); setTimeout(function () { m.openPopup(); }, 850); }; M.lista.appendChild(li);
        });
      });
      var cont = document.getElementById("mapa-contagem");
      if (cont && (tot.clientes || tot.negocios)) cont.innerHTML = "<span><b>" + tot.clientes + "</b>clientes na plataforma</span><span><b>" + tot.negocios + "</b>negócios fechados</span>";
    });
  }

  // ---------- mapa de atuação ----------
  var mapaFeito = false;
  function carregarMapa() {
    if (mapaFeito || !window.L || !R.atuacao) return; mapaFeito = true;
    var sede = sedeAtual = R.atuacao.filter(function (c) { return c.sede; })[0] || R.atuacao[0];
    var mapa = mapaAtual = L.map("mapa-leaflet", { scrollWheelZoom: true, dragging: true, touchZoom: true, doubleClickZoom: true, tap: false, zoomControl: true, attributionControl: true, wheelPxPerZoomLevel: 90 })
      .setView([sede.lat, sede.lng], 7);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 13, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapa);
    var limites = [];
    var lista = document.getElementById("mapa-lista");
    var marcadores = {};
    R.atuacao.forEach(function (c) {
      var m = L.marker([c.lat, c.lng], { icon: L.divIcon({ className: "", html: '<img class="pino-espiga' + (c.sede ? " pino-espiga--sede" : "") + '" src="img/pino-espiga.svg" alt="">', iconSize: c.sede ? [40, 52] : [28, 36], iconAnchor: c.sede ? [20, 51] : [14, 35] }) }).addTo(mapa);
      m.bindTooltip(c.sede ? c.cidade + " · sede" : c.cidade, { className: "rotulo-mapa", direction: "top", offset: [0, c.sede ? -46 : -30] });
      m.bindPopup(function () { return popupCidade(c); }, { className: "popup-rota", maxWidth: 300, minWidth: 250, autoPanPaddingTopLeft: [20, 20], autoPanPaddingBottomRight: [20, 20] });
      m.on("click", function () { if (window.mostrarPraca) window.mostrarPraca(c.cidade); });
      if (!c.sede) desenharRota(c);
      limites.push([c.lat, c.lng]);
      marcadores[c.cidade] = m;
      var li = document.createElement("li"); li.textContent = c.cidade; if (c.sede) li.className = "sede";
      li.onclick = function () {
        lista.querySelectorAll("li").forEach(function (x) { x.classList.remove("ativo"); }); li.classList.add("ativo");
        mapa.flyTo([c.lat, c.lng], 9, { duration: .8 }); setTimeout(function () { m.openPopup(); }, 850);
      };
      lista.appendChild(li);
    });
    window.ROTA_MAPA = { mapa: mapa, sede: sede, marcadores: marcadores, lista: lista, rota: desenharRota };
    numerosNoMapa();
    L.circle([sede.lat, sede.lng], { radius: 150000, color: "#2f7a34", weight: 1, fillColor: "#2f7a34", fillOpacity: .08 }).addTo(mapa);
    mapa.fitBounds(limites, { padding: [30, 30] });
    var bt = document.getElementById("mapa-ativar"); if (bt) bt.hidden = true;
  }

  function popupCidade(c) {
    var nome = c.cidade.replace(/ \(.*\)$/, "");
    var cot = (window.ROTA_COTACOES || []).filter(function (x) { return x.praca === nome; });
    var zap = String(R.whatsapp || "").replace(/\D/g, "");
    var M = window.ROTA_MERCADO || {}, F = M.fisico || {}, U = M.futuro || {};
    var reais = function (v) { return "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    function ref(produto) {
      var l = produto === "Soja" ? F.soja_pracas : produto === "Milho" ? F.milho_pracas : null;
      var p = (l || []).filter(function (x) { return /Rio Verde|Jataí/.test(x.praca); })[0];
      return p ? { v: reais(p.valor), o: "ref. " + p.praca } : null;
    }
    // preço físico: o da Rota nesta praça; sem ele, a referência regional
    var fis = ["Soja", "Milho", "Sorgo", "Trigo"].map(function (pr) {
      var r = cot.filter(function (x) { return x.produto === pr && tem(x.valor); })[0];
      if (r) return "<tr><td>" + pr + "</td><td><b>" + esc(r.valor) + '</b><small>preço Rota</small></td></tr>';
      var f = ref(pr); return f ? "<tr><td>" + pr + "</td><td><b>" + f.v + "</b><small>" + esc(f.o) + "</small></td></tr>" : "";
    }).join("") || '<tr><td colspan="2">Cotação sob consulta nesta praça.</td></tr>';
    // futuro e câmbio
    var fut = "";
    var b3 = (U.milho_b3 || [])[0]; if (b3) fut += "<tr><td>Milho B3 · " + esc(String(b3.contrato).replace("/20", "/")) + "</td><td><b>" + reais(b3.valor) + "</b></td></tr>";
    var sc = (U.soja_chicago || [])[0]; if (sc) fut += "<tr><td>Soja Chicago · " + esc(sc.contrato) + "</td><td><b>US$ " + Number(sc.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "</b><small>por bushel</small></td></tr>";
    if (M.dolar && M.dolar.valor) fut += "<tr><td>Dólar</td><td><b>" + reais(M.dolar.valor) + "</b></td></tr>";
    // números da plataforma nesta cidade
    var nn = (window.ROTA_NUMEROS || {})[semAcento(c.cidade)] || {};
    var abertas = 0;
    try { var db = JSON.parse(localStorage.getItem("rota_plataforma_demo") || "null"); if (db) abertas = db.ofertas.filter(function (o) { return o.situacao === "aberta" && semAcento(o.cidade) === semAcento(c.cidade); }).length; } catch (e) {}
    var num = function (v, r) { return '<div><b>' + (+v || 0) + "</b><span>" + r + "</span></div>"; };
    return '<div class="popup-rota__cab"><strong>' + esc(c.cidade) + "</strong>" + (c.sede ? '<em>sede</em>' : "") + "</div>" +
      (c.setor ? '<p class="popup-rota__setor">' + esc(c.setor) + "</p>" : "") +
      '<div class="popup-rota__nums">' + num(nn.clientes, "clientes") + num(nn.negocios, "negócios fechados") + num(abertas, "ofertas abertas") + "</div>" +
      '<p class="popup-rota__tit">Mercado físico</p><table class="popup-rota__tab">' + fis + "</table>" +
      (fut ? '<p class="popup-rota__tit">Futuro e câmbio</p><table class="popup-rota__tab">' + fut + "</table>" : "") +
      '<div class="popup-rota__acoes"><a class="popup-rota__bt popup-rota__bt--vazado" href="plataforma.html">Ver ofertas</a>' +
      (zap ? '<a class="popup-rota__bt" target="_blank" rel="noopener" href="https://wa.me/55' + zap + "?text=" + encodeURIComponent("Olá! Quero negociar grãos em " + c.cidade + ".") + '">Negociar aqui</a>' : "") + "</div>";
  }

  // carrega o pesado só perto da tela
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (en) {
      if (!en.isIntersecting) return;
      if (en.target.id === "mercado") carregarTV();
      if (en.target.id === "mapa") carregarMapa();
      io.unobserve(en.target);
    });
  }, { rootMargin: "400px" });
  ["mercado", "mapa"].forEach(function (i) { var el = document.getElementById(i); if (el) io.observe(el); });
})();

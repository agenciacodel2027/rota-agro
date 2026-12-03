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

  // ---------- mapa de atuação ----------
  var mapaFeito = false;
  function carregarMapa() {
    if (mapaFeito || !window.L || !R.atuacao) return; mapaFeito = true;
    var sede = R.atuacao.filter(function (c) { return c.sede; })[0] || R.atuacao[0];
    var mapa = L.map("mapa-leaflet", { scrollWheelZoom: true, dragging: true, touchZoom: true, doubleClickZoom: true, tap: false, zoomControl: true, attributionControl: true, wheelPxPerZoomLevel: 90 })
      .setView([sede.lat, sede.lng], 7);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 13, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapa);
    var limites = [];
    var lista = document.getElementById("mapa-lista");
    var marcadores = {};
    R.atuacao.forEach(function (c) {
      var m = L.marker([c.lat, c.lng], { icon: L.divIcon({ className: "", html: '<div class="pino' + (c.sede ? " pino--sede" : "") + '"></div>', iconSize: c.sede ? [26, 26] : [16, 16], iconAnchor: c.sede ? [13, 13] : [8, 8] }) }).addTo(mapa);
      m.bindTooltip(c.sede ? c.cidade + " · sede da Rota" : c.cidade, { className: "rotulo-mapa", direction: "top", offset: [0, -10], permanent: !!c.sede });
      m.bindPopup(function () { return popupCidade(c); }, { className: "popup-rota", maxWidth: 260 });
      m.on("click", function () { if (window.mostrarPraca) window.mostrarPraca(c.cidade); });
      if (!c.sede) L.polyline([[sede.lat, sede.lng], [c.lat, c.lng]], { color: "#efbd2e", weight: 1.5, opacity: .7, dashArray: "4 6" }).addTo(mapa);
      limites.push([c.lat, c.lng]);
      marcadores[c.cidade] = m;
      var li = document.createElement("li"); li.textContent = c.cidade; if (c.sede) li.className = "sede";
      li.onclick = function () {
        lista.querySelectorAll("li").forEach(function (x) { x.classList.remove("ativo"); }); li.classList.add("ativo");
        mapa.flyTo([c.lat, c.lng], 9, { duration: .8 }); setTimeout(function () { m.openPopup(); }, 850);
      };
      lista.appendChild(li);
    });
    L.circle([sede.lat, sede.lng], { radius: 150000, color: "#2f7a34", weight: 1, fillColor: "#2f7a34", fillOpacity: .08 }).addTo(mapa);
    mapa.fitBounds(limites, { padding: [30, 30] });
    var bt = document.getElementById("mapa-ativar"); if (bt) bt.hidden = true;
  }

  function popupCidade(c) {
    var nome = c.cidade.replace(/ \(.*\)$/, "");
    var cot = (window.ROTA_COTACOES || []).filter(function (x) { return x.praca === nome; });
    var zap = String(R.whatsapp || "").replace(/\D/g, "");
    var linhas = cot.length ? cot.map(function (x) { return "<tr><td>" + esc(x.produto) + "</td><td><b>" + (tem(x.valor) ? esc(x.valor) : "sob consulta") + "</b></td></tr>"; }).join("")
      : '<tr><td colspan="2">Cotação sob consulta nesta praça.</td></tr>';
    return "<strong>" + esc(c.cidade) + (c.sede ? " · sede da Rota" : "") + '</strong><table class="popup-rota__tab">' + linhas + "</table>" +
      (zap ? '<a class="popup-rota__bt" target="_blank" rel="noopener" href="https://wa.me/55' + zap + "?text=" + encodeURIComponent("Olá! Quero negociar grãos em " + c.cidade + ".") + '">Negociar em ' + esc(nome) + "</a>" : "");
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

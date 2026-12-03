// Mercado ao vivo: faixa de cotações no topo, dólar (AwesomeAPI), Chicago/B3 (TradingView) e mapa de atuação.
(function () {
  var R = window.ROTA || {};
  var tem = function (v) { return v != null && String(v).trim() && String(v).trim().toUpperCase() !== "PENDENTE"; };
  var esc = function (x) { return String(x).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var fmt = function (n, casas) { return Number(n).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }); };

  // ---------- faixa no topo ----------
  var moedas = [], locais = [];
  function montarTicker() {
    var itens = moedas.concat(locais);
    if (!itens.length) return;
    var html = itens.map(function (t) {
      return '<span class="tk"><em>' + esc(t.rot) + "</em><b>" + esc(t.val) + "</b>" + (t.var != null ? '<span class="' + (t.var >= 0 ? "sobe" : "desce") + '">' + (t.var >= 0 ? "▲ " : "▼ ") + fmt(Math.abs(t.var), 2) + "%</span>" : "") + "</span>";
    }).join("");
    var tr = document.getElementById("ticker");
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
        document.getElementById("dolar-valor").textContent = "R$ " + fmt(u.bid, 4);
        var dv = document.getElementById("dolar-var");
        dv.textContent = (v >= 0 ? "▲ " : "▼ ") + fmt(Math.abs(v), 2) + "% hoje";
        dv.className = "mercado__var " + (v >= 0 ? "sobe" : "desce");
        var d = new Date(Number(u.timestamp) * 1000);
        document.getElementById("dolar-hora").textContent = "Atualizado às " + d.toLocaleTimeString("pt-BR").slice(0, 5) + " · máx. R$ " + fmt(u.high, 4) + " · mín. R$ " + fmt(u.low, 4);
      })
      .catch(function () { document.getElementById("dolar-hora").textContent = "Sem conexão com a cotação agora."; });
  }
  buscarMoedas();
  setInterval(buscarMoedas, 60000);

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
    var mapa = L.map("mapa-leaflet", { scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false, zoomControl: true, attributionControl: true })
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
    var bt = document.getElementById("mapa-ativar");
    bt.onclick = function () { mapa.scrollWheelZoom.enable(); mapa.dragging.enable(); bt.hidden = true; };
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

(function () {
  "use strict";
  // =====================================================================
  //  Painel da Rota Agro Corretora
  //  Tudo fica guardado neste aparelho (localStorage "rota_painel").
  //  Só cotações e oportunidades vão para o site (publicado.js no GitHub).
  // =====================================================================
  const R = window.ROTA || {};
  const CHAVE = "rota_painel", GH_CHAVE = "rota_github", SENHA_CHAVE = "rota_senha";
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const hojeISO = () => new Date().toISOString().slice(0, 10);
  const dataBR = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");
  const dias = (iso) => (iso ? Math.round((new Date(iso + "T12:00:00") - new Date(hojeISO() + "T12:00:00")) / 864e5) : null);
  const num = (v) => { const n = parseFloat(String(v == null ? "" : v).replace(/\./g, "").replace(",", ".")); return isNaN(n) ? 0 : n; };
  const real = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const sacas = (n) => Math.round(n).toLocaleString("pt-BR") + " sc";
  const soNum = (t) => { const n = String(t || "").replace(/\D/g, ""); return n && n.length <= 11 ? "55" + n : n; };
  const GRAOS = ["Milho", "Soja", "Sorgo", "Trigo", "Feijão", "Outro"];

  const SIT_CT = { negociando: "Negociando", fechado: "Fechado", em_entrega: "Em entrega", entregue: "Entregue", pago: "Pago", cancelado: "Cancelado" };
  const ETAPAS = { novo: "Novo contato", conversando: "Conversando", proposta: "Proposta", cliente: "Cliente ativo", parado: "Parado" };

  // ---------------- dados ----------------
  let D = carregar();
  function carregar() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch (e) {}
    d = d || {};
    d.cotacoes = d.cotacoes || (R.cotacoes || []).map((c) => Object.assign({}, c, { valor: c.valor === "PENDENTE" ? "" : c.valor }));
    d.cotacoesAtualizadasEm = d.cotacoesAtualizadasEm || "";
    d.lotes = d.lotes || [];
    d.clientes = d.clientes || [];
    d.contratos = d.contratos || [];
    d.pedidos = d.pedidos || [];
    return d;
  }
  function salvar() { localStorage.setItem(CHAVE, JSON.stringify(D)); }
  const cliente = (cid) => D.clientes.find((c) => c.id === cid);
  const nomeCli = (cid) => (cliente(cid) || {}).nome || "—";

  function contas(c) {
    const qtd = num(c.sacas), preco = num(c.preco);
    const entregue = (c.entregas || []).reduce((s, e) => s + num(e.sacas), 0);
    const total = qtd * preco;
    // sem comissão no contrato: usa a padrão da Rota (dados.js)
    const semValor = !String(c.comissaoValor || "").trim() && R.comissao;
    const cTipo = semValor ? R.comissao.tipo : c.comissaoTipo, cValor = semValor ? R.comissao.valor : num(c.comissaoValor);
    const comissao = cTipo === "%" ? total * cValor / 100 : qtd * cValor;
    return { qtd, preco, total, entregue, saldo: Math.max(qtd - entregue, 0), comissao, pct: qtd ? Math.min(entregue / qtd, 1) : 0 };
  }
  const ativo = (c) => !["pago", "cancelado"].includes(c.situacao);

  // ---------------- utilidades de tela ----------------
  let tt;
  function avisar(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(tt); tt = setTimeout(() => (el.hidden = true), 2600); }
  function irPara(aba) {
    $$(".abas button").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === aba));
    $$(".aba").forEach((s) => (s.hidden = s.id !== "aba-" + aba));
    ({ hoje: telaHoje, contratos: telaContratos, clientes: telaClientes, lotes: telaLotes, cotacoes: telaCotacoes, redes: telaRedes, pedidos: telaPedidos, config: () => {} })[aba]();
    window.scrollTo(0, 0);
    history.replaceState(null, "", "#" + aba);
  }
  $$(".abas button").forEach((b) => (b.onclick = () => irPara(b.dataset.aba)));

  const J = $("#janela");
  function abrirJanela(titulo, corpo, botoes) {
    $("#janela-titulo").textContent = titulo;
    $("#janela-corpo").innerHTML = corpo;
    const pe = $("#janela-pe"); pe.innerHTML = "";
    botoes.forEach((b) => { const el = document.createElement("button"); el.type = "button"; el.className = "bt " + (b.cls || ""); el.textContent = b.t; el.onclick = b.f; pe.appendChild(el); });
    J.showModal();
  }
  const fecharJanela = () => J.close();
  $("#janela-fechar").onclick = fecharJanela;
  const campo = (rot, html) => '<label class="campo"><span>' + rot + "</span>" + html + "</label>";
  const inp = (nome, val, extra) => '<input name="' + nome + '" value="' + esc(val) + '" ' + (extra || "") + ">";
  const sel = (nome, ops, val) => '<select name="' + nome + '">' + Object.entries(ops).map(([k, v]) => '<option value="' + esc(k) + '"' + (k === val ? " selected" : "") + ">" + esc(v) + "</option>").join("") + "</select>";
  const lerForm = () => { const o = {}; $$("#janela-corpo [name]").forEach((el) => (o[el.name] = el.type === "checkbox" ? el.checked : el.value.trim())); return o; };
  const opsGraos = () => Object.fromEntries(GRAOS.map((g) => [g, g]));

  // ================================================================
  //  HOJE
  // ================================================================
  // quanto a Rota ganha: comissão negócio por negócio e mês a mês
  function telaGanhos() {
    const box = $("#ganhos-lista"); if (!box) return;
    const C = R.comissao;
    $("#ganhos-regra").textContent = C ? "(padrão: " + (C.tipo === "%" ? String(C.valor).replace(".", ",") + "% do valor" : real(C.valor) + " por saca") + (C.confirmada ? "" : ", provisório") + ")" : "";
    const lista = D.contratos.filter((c) => c.situacao !== "cancelado").slice().sort((a, b) => (b.data || "").localeCompare(a.data || ""));
    const mes = new Date().toISOString().slice(0, 7);
    const meses = {};
    lista.forEach((c) => { const m = (c.data || "").slice(0, 7); if (m) meses[m] = (meses[m] || 0) + contas(c).comissao; });
    const chaves = Object.keys(meses).sort().slice(-6);
    const maior = Math.max(1, ...chaves.map((k) => meses[k]));
    const nomeMes = (k) => new Date(k + "-15").toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    $("#ganhos-meses").innerHTML = chaves.length ? chaves.map((k) => '<div class="ganhos__mes' + (k === mes ? " ganhos__mes--atual" : "") + '"><b>' + real(meses[k]) + '</b><i style="height:' + Math.max(6, Math.round(meses[k] / maior * 90)) + 'px"></i><span>' + nomeMes(k) + "</span></div>").join("") : "";
    if (!lista.length) { box.innerHTML = '<p class="vazio">Nenhum negócio ainda. Quando fechar um contrato, a comissão aparece aqui.</p>'; return; }
    box.innerHTML = '<div class="ganhos__linha ganhos__linha--cab"><span>Negócio</span><span>Sacas</span><span>Valor do negócio</span><span>Comissão</span><span>Situação</span></div>' +
      lista.map((c) => {
        const k = contas(c);
        const regra = c.comissaoValor ? (c.comissaoTipo === "%" ? c.comissaoValor + "%" : "R$ " + c.comissaoValor + "/sc") : C ? "padrão" + (C.confirmada ? "" : ", provisório") : "sem comissão";
        return '<button type="button" class="ganhos__linha" data-ct="' + c.id + '"><span><b>' + esc(c.produto || "") + " · " + esc(nomeCli(c.vendedorId)) + " → " + esc(nomeCli(c.compradorId)) + "</b><small>Contrato " + esc(c.numero || "") + (c.protocolo ? " · " + esc(c.protocolo) : "") + " · " + (c.data ? c.data.split("-").reverse().join("/") : "") + "</small></span>" +
          "<span>" + sacas(k.qtd) + "</span><span>" + (k.total ? real(k.total) : "—") + "</span><span><b>" + real(k.comissao) + "</b><small>" + esc(regra) + "</small></span>" +
          '<span class="' + (c.comissaoRecebida ? "ok" : "falta") + '">' + (c.comissaoRecebida ? "Recebida" : "A receber") + "</span></button>";
      }).join("") +
      '<div class="ganhos__linha ganhos__linha--total"><span>Total</span><span>' + sacas(lista.reduce((t, c) => t + contas(c).qtd, 0)) + "</span><span>" + real(lista.reduce((t, c) => t + contas(c).total, 0)) + "</span><span><b>" + real(lista.reduce((t, c) => t + contas(c).comissao, 0)) + "</b></span><span></span></div>";
    $$(".ganhos__linha[data-ct]", box).forEach((b) => (b.onclick = () => { const c = D.contratos.find((x) => x.id === b.dataset.ct); if (c && typeof formContrato === "function") formContrato(c); }));
  }

  function telaHoje() {
    const d = new Date();
    $("#hoje-data").textContent = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    const h = d.getHours();
    $("#aba-hoje h1").textContent = (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + ", equipe Rota";

    const at = D.contratos.filter(ativo);
    const aEntregar = at.reduce((s, c) => s + contas(c).saldo, 0);
    const comAReceber = D.contratos.filter((c) => c.situacao !== "cancelado" && !c.comissaoRecebida).reduce((s, c) => s + contas(c).comissao, 0);
    const ano = String(d.getFullYear());
    const comAno = D.contratos.filter((c) => c.comissaoRecebida && (c.data || "").startsWith(ano)).reduce((s, c) => s + contas(c).comissao, 0);
    $("#hoje-numeros").innerHTML =
      numero("Contratos ativos", at.length, D.contratos.length + " no total") +
      numero("Sacas a entregar", Math.round(aEntregar).toLocaleString("pt-BR"), "saldo dos ativos") +
      numero("Comissão a receber", real(comAReceber), "ainda não recebida", true) +
      numero("Comissão recebida", real(comAno), "em " + ano);
    telaGanhos();

    // alertas inteligentes
    const al = [];
    const hj = hojeISO();
    if (D.cotacoesAtualizadasEm.slice(0, 10) !== new Date().toLocaleDateString("pt-BR"))
      al.push({ u: false, t: "Cotações do site ainda não foram atualizadas hoje.", ir: "cotacoes" });
    at.forEach((c) => {
      const k = contas(c), nome = c.produto + " · " + nomeCli(c.vendedorId) + " → " + nomeCli(c.compradorId);
      const dEnt = dias(c.entregaFim);
      if (k.saldo > 0 && dEnt != null && dEnt < 0) al.push({ u: true, t: "Entrega atrasada há " + -dEnt + " dia(s): " + nome + " (faltam " + sacas(k.saldo) + ")", ct: c.id });
      else if (k.saldo > 0 && dEnt != null && dEnt <= 7) al.push({ u: false, t: "Entrega vence em " + dEnt + " dia(s): " + nome + " (faltam " + sacas(k.saldo) + ")", ct: c.id });
      const dPag = dias(c.pagamento);
      if (c.situacao !== "pago" && dPag != null && dPag < 0) al.push({ u: true, t: "Pagamento vencido há " + -dPag + " dia(s): " + nome, ct: c.id });
      else if (c.situacao !== "pago" && dPag != null && dPag <= 5) al.push({ u: false, t: "Pagamento vence em " + dPag + " dia(s): " + nome, ct: c.id });
      if (c.situacao === "entregue" && !c.comissaoRecebida) al.push({ u: false, t: "Entregue: cobrar a comissão de " + real(k.comissao) + " (" + nome + ")", ct: c.id });
    });
    D.clientes.filter((c) => ["conversando", "proposta"].includes(c.etapa)).forEach((c) => {
      const ult = (c.historico || []).map((x) => x.data).sort().pop() || c.criado;
      const dd = -dias(ult);
      if (dd >= 7) al.push({ u: false, t: "Sem conversa com " + c.nome + " há " + dd + " dias (" + ETAPAS[c.etapa] + ")", cl: c.id });
    });
    D.lotes.filter((l) => l.situacao === "ativo" && l.criado && -dias(l.criado) > 15).forEach((l) =>
      al.push({ u: false, t: "Oportunidade no ar há mais de 15 dias: " + l.produto + " " + (l.quantidade || "") + ". Ainda vale?", ir: "lotes" }));
    al.sort((a, b) => b.u - a.u);
    const ul = $("#hoje-alertas");
    ul.innerHTML = al.length ? "" : '<li class="ok"><i>✔</i>Tudo em dia. Nenhum prazo apertado.</li>';
    al.slice(0, 12).forEach((a) => {
      const li = document.createElement("li"); if (a.u) li.className = "urg";
      li.innerHTML = "<i>" + (a.u ? "⚠" : "•") + "</i><span>" + esc(a.t) + "</span>";
      li.onclick = () => (a.ct ? (irPara("contratos"), formContrato(D.contratos.find((c) => c.id === a.ct))) : a.cl ? (irPara("clientes"), formCliente(cliente(a.cl))) : irPara(a.ir));
      ul.appendChild(li);
    });

    // volume por grão
    const porGrao = {};
    at.forEach((c) => (porGrao[c.produto] = (porGrao[c.produto] || 0) + contas(c).qtd));
    const max = Math.max(1, ...Object.values(porGrao));
    $("#hoje-graos").innerHTML = Object.keys(porGrao).length
      ? Object.entries(porGrao).sort((a, b) => b[1] - a[1]).map(([g, q]) => '<div class="barra"><div><span>' + esc(g) + "</span><span>" + sacas(q) + '</span></div><span><i style="width:' + (q / max) * 100 + '%"></i></span></div>').join("")
      : '<p class="sub">Quando houver contratos ativos, o volume de cada grão aparece aqui.</p>';
  }
  const numero = (rot, v, s, escuro) => '<div class="num' + (escuro ? " num--escuro" : "") + '"><span>' + rot + "</span><b>" + v + "</b><small>" + s + "</small></div>";

  // ================================================================
  //  CONTRATOS
  // ================================================================
  let filtroCt = "ativos";
  function telaContratos() {
    const f = { ativos: "Ativos", ...SIT_CT, todos: "Todos" };
    $("#ct-filtros").innerHTML = Object.entries(f).map(([k, v]) => '<button class="chip' + (k === filtroCt ? " ativo" : "") + '" data-f="' + k + '">' + v + "</button>").join("");
    $$("#ct-filtros .chip").forEach((b) => (b.onclick = () => { filtroCt = b.dataset.f; telaContratos(); }));
    const lista = D.contratos.filter((c) => filtroCt === "todos" || (filtroCt === "ativos" ? ativo(c) : c.situacao === filtroCt))
      .sort((a, b) => (b.data || "").localeCompare(a.data || ""));
    const box = $("#ct-lista");
    if (!lista.length) { box.innerHTML = '<div class="vazio">Nenhum contrato aqui. Clique em <b>+ Novo contrato</b> para registrar um negócio.</div>'; return; }
    box.innerHTML = "";
    lista.forEach((c) => {
      const k = contas(c);
      const atraso = k.saldo > 0 && ativo(c) && dias(c.entregaFim) < 0;
      const el = document.createElement("div"); el.className = "item";
      el.innerHTML = '<div><div class="item__tit">Nº ' + esc(c.numero) + (c.protocolo ? ' <small class="prot">' + esc(c.protocolo) + "</small>" : "") + " · " + esc(c.produto) + " · " + sacas(k.qtd) +
        ' <span class="tag tag--' + c.situacao + '">' + SIT_CT[c.situacao] + "</span>" + (atraso ? '<span class="tag tag--atraso">Entrega atrasada</span>' : "") + (c.exemplo ? '<span class="tag tag--exemplo">Exemplo</span>' : "") + "</div>" +
        '<div class="item__info">' + esc(nomeCli(c.vendedorId)) + " → " + esc(nomeCli(c.compradorId)) + " · " + esc(c.modalidade || "") + " · " + (k.preco ? real(k.preco) + "/sc · total " + real(k.total) : "preço a definir") +
        " · comissão " + real(k.comissao) + (c.comissaoRecebida ? " ✔" : "") + "</div></div>" +
        '<div class="item__acoes"><button class="bt bt--mini" data-a="ent">+ Entrega</button><button class="bt bt--mini" data-a="imp">Confirmação</button><button class="bt bt--mini" data-a="oc">Ordem de carregamento</button><button class="bt bt--mini bt--ouro" data-a="abrir">Abrir</button></div>' +
        '<div class="prog">Entregue ' + sacas(k.entregue) + '<span><i style="width:' + k.pct * 100 + '%"></i></span>' + (k.saldo ? "falta " + sacas(k.saldo) : "completo") + " · entrega até " + dataBR(c.entregaFim) + "</div>";
      el.querySelector('[data-a="abrir"]').onclick = () => formContrato(c);
      el.querySelector('[data-a="ent"]').onclick = () => formEntrega(c);
      el.querySelector('[data-a="imp"]').onclick = () => imprimir(c);
      el.querySelector('[data-a="oc"]').onclick = () => ordemCarregamento(c);
      box.appendChild(el);
    });
  }
  $("#ct-novo").onclick = () => formContrato();
  if ($("#ct-relatorio")) $("#ct-relatorio").onclick = () => relatorioGeral();

  function opsClientes(tipo) {
    const o = { "": "— escolha —" };
    D.clientes.filter((c) => !tipo || c.tipo === tipo || c.tipo === "ambos").sort((a, b) => a.nome.localeCompare(b.nome)).forEach((c) => (o[c.id] = c.nome + (c.cidade ? " (" + c.cidade + ")" : "")));
    return o;
  }
  function proximoNumero() {
    const ano = new Date().getFullYear();
    const n = D.contratos.filter((c) => String(c.numero).endsWith("/" + ano)).length + 1;
    return String(n).padStart(3, "0") + "/" + ano;
  }
  function formContrato(c) {
    const novo = !c;
    c = c || { id: id(), numero: proximoNumero(), data: hojeISO(), produto: "Milho", modalidade: "Físico", frete: "FOB", comissaoTipo: (R.comissao || {}).tipo || "R$/saca", comissaoValor: R.comissao ? String(R.comissao.valor).replace(".", ",") : "", situacao: "negociando", entregas: [] };
    const corpo =
      '<div class="grade">' + campo("Nº do contrato", inp("numero", c.numero)) + campo("Data do negócio", inp("data", c.data, 'type="date"')) + campo("Situação", sel("situacao", SIT_CT, c.situacao)) + "</div>" +
      '<p class="secao-j">Partes</p><div class="grade">' + campo("Vendedor (produtor)", sel("vendedorId", opsClientes("produtor"), c.vendedorId || "")) + campo("Comprador", sel("compradorId", opsClientes("comprador"), c.compradorId || "")) + "</div>" +
      '<p class="sub" style="margin:-4px 0 10px">Não achou? Cadastre antes em <b>Clientes</b> (tipo Produtor ou Comprador).</p>' +
      '<p class="secao-j">Negócio</p><div class="grade">' + campo("Grão", sel("produto", opsGraos(), c.produto)) + campo("Modalidade", sel("modalidade", { "Físico": "Físico (disponível)", "Futuro": "Futuro" }, c.modalidade)) +
      campo("Quantidade (sacas 60 kg)", inp("sacas", c.sacas || "", 'inputmode="decimal" data-calc')) + campo("Preço por saca (R$)", inp("preco", c.preco || "", 'inputmode="decimal" data-calc')) + "</div>" +
      '<div class="grade">' + campo("Frete", sel("frete", { FOB: "FOB (comprador busca)", CIF: "CIF (entregue no destino)" }, c.frete)) + campo("Local de entrega", inp("localEntrega", c.localEntrega || "")) +
      campo("Entregar de", inp("entregaIni", c.entregaIni || "", 'type="date"')) + campo("Entregar até", inp("entregaFim", c.entregaFim || "", 'type="date"')) + campo("Pagamento em", inp("pagamento", c.pagamento || "", 'type="date"')) + "</div>" +
      '<p class="secao-j">Comissão da corretora</p><div class="grade">' + campo("Tipo", sel("comissaoTipo", { "R$/saca": "R$ por saca", "%": "% do valor" }, c.comissaoTipo)) + campo("Valor", inp("comissaoValor", c.comissaoValor || "", 'inputmode="decimal" data-calc')) +
      '<label class="campo"><span>Comissão recebida?</span><select name="comissaoRecebida"><option value="">Ainda não</option><option value="1"' + (c.comissaoRecebida ? " selected" : "") + ">Sim, recebida</option></select></label></div>" +
      '<div class="calc" id="calc"></div>' +
      campo("Observações (qualidade, umidade, condições)", '<textarea name="obs" rows="3">' + esc(c.obs || "") + "</textarea>") +
      '<p class="secao-j">Entregas (romaneios)</p><div id="ent-lista"></div>';
    abrirJanela(novo ? "Novo contrato" : "Contrato Nº " + c.numero, corpo, [
      ...(novo ? [] : [{ t: "Excluir", cls: "bt--leve bt--perigo", f: () => { if (confirm("Excluir este contrato?")) { D.contratos = D.contratos.filter((x) => x.id !== c.id); salvar(); fecharJanela(); telaContratos(); } } },
        { t: "Imprimir confirmação", f: () => { guardar(); imprimir(c); } }]),
      { t: "Cancelar", cls: "bt--leve", f: fecharJanela },
      { t: "Salvar contrato", cls: "bt--ouro", f: () => { if (guardar()) { fecharJanela(); avisar("Contrato salvo."); telaAtual(); } } }
    ]);
    function guardar() {
      const o = lerForm();
      if (!o.sacas) { alert("Informe a quantidade de sacas."); return false; }
      Object.assign(c, o, { comissaoRecebida: !!o.comissaoRecebida });
      if (!D.contratos.includes(c)) D.contratos.push(c);
      if (c.comissaoRecebida && c.situacao === "entregue") c.situacao = "pago";
      salvar(); return true;
    }
    const calc = () => {
      const o = lerForm(); const k = contas(Object.assign({}, c, o));
      $("#calc").innerHTML = "<div><span>Valor do negócio</span><b>" + real(k.total) + "</b></div><div><span>Comissão</span><b>" + real(k.comissao) + "</b></div><div><span>Saldo a entregar</span><b>" + sacas(k.saldo) + "</b></div>";
    };
    $$("#janela-corpo [data-calc], #janela-corpo [name=comissaoTipo]").forEach((el) => (el.oninput = calc)); calc();
    desenharEntregas(c);
  }
  function desenharEntregas(c) {
    const box = $("#ent-lista"); if (!box) return;
    const es = c.entregas || [];
    box.innerHTML = (es.length ? '<table class="tab-ent"><tr><th>Data</th><th>Sacas</th><th>Romaneio / NF</th><th></th></tr>' +
      es.map((e, i) => "<tr><td>" + dataBR(e.data) + "</td><td>" + sacas(num(e.sacas)) + "</td><td>" + esc(e.romaneio || "") + '</td><td><button type="button" class="bt bt--mini bt--leve" data-i="' + i + '">remover</button></td></tr>').join("") + "</table>"
      : '<p class="sub">Nenhuma entrega registrada.</p>') + '<button type="button" class="bt bt--mini" id="ent-add">+ Registrar entrega</button>';
    $$("[data-i]", box).forEach((b) => (b.onclick = () => { es.splice(+b.dataset.i, 1); salvar(); desenharEntregas(c); }));
    $("#ent-add").onclick = () => {
      const s = prompt("Quantas sacas foram entregues?"); if (!s) return;
      const r = prompt("Nº do romaneio ou da nota (opcional):") || "";
      c.entregas = es; es.push({ data: hojeISO(), sacas: s, romaneio: r });
      atualizarSituacao(c); salvar(); desenharEntregas(c);
      const sit = $('#janela-corpo [name=situacao]'); if (sit) sit.value = c.situacao;
    };
  }
  function atualizarSituacao(c) {
    const k = contas(c);
    if (k.saldo <= 0 && ["fechado", "em_entrega", "negociando"].includes(c.situacao)) c.situacao = "entregue";
    else if (k.entregue > 0 && ["fechado", "negociando"].includes(c.situacao)) c.situacao = "em_entrega";
  }
  function formEntrega(c) {
    const k = contas(c);
    abrirJanela("Entrega · Nº " + c.numero, '<p class="sub" style="margin-bottom:14px">' + esc(c.produto) + ": faltam " + sacas(k.saldo) + " de " + sacas(k.qtd) + ".</p>" +
      '<div class="grade">' + campo("Data", inp("data", hojeISO(), 'type="date"')) + campo("Sacas entregues", inp("sacas", "", 'inputmode="decimal" autofocus')) + campo("Romaneio / NF", inp("romaneio", "")) + "</div>", [
      { t: "Cancelar", cls: "bt--leve", f: fecharJanela },
      { t: "Registrar", cls: "bt--ouro", f: () => { const o = lerForm(); if (!num(o.sacas)) return alert("Informe as sacas."); (c.entregas = c.entregas || []).push(o); atualizarSituacao(c); salvar(); fecharJanela(); avisar("Entrega registrada."); telaAtual(); } }
    ]);
  }
  function imprimir(c) {
    const k = contas(c), v = cliente(c.vendedorId) || {}, cp = cliente(c.compradorId) || {};
    const w = window.open("", "_blank");
    const linha = (a, b) => "<tr><th>" + a + "</th><td>" + esc(b || "—") + "</td></tr>";
    w.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Confirmação de negócio ' + esc(c.numero) + '</title><style>body{font-family:Segoe UI,Arial,sans-serif;max-width:760px;margin:30px auto;color:#1b231d;padding:0 20px}header{display:flex;align-items:center;gap:16px;border-bottom:3px solid #efbd2e;padding-bottom:14px}header img{width:70px;border-radius:50%}h1{font-size:22px;margin:0}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{text-align:left;padding:8px;border-bottom:1px solid #ddd;font-size:14px}th{width:38%;color:#555}h2{font-size:15px;margin:22px 0 4px;text-transform:uppercase;letter-spacing:.08em;color:#2f7a34}.ass{display:flex;gap:40px;margin-top:60px}.ass div{flex:1;border-top:1px solid #333;text-align:center;padding-top:6px;font-size:13px}small{color:#666}</style></head><body>' +
      '<header><img src="' + location.href.replace(/admin\.html.*$/, "") + 'img/logo.png" alt=""><div><h1>Confirmação de negócio Nº ' + esc(c.numero) + "</h1><small>Rota Agro Corretora · " + esc(R.telefoneFixo || "") + " · " + esc(R.email || "") + "</small></div></header>" +
      "<h2>Partes</h2><table>" + linha("Vendedor", v.nome) + linha("Documento / fazenda", [v.documento, v.fazenda].filter(Boolean).join(" · ")) + linha("Cidade", v.cidade) + linha("Comprador", cp.nome) + linha("Documento", cp.documento) + linha("Cidade", cp.cidade) + "</table>" +
      "<h2>Negócio</h2><table>" + linha("Data", dataBR(c.data)) + (c.protocolo ? linha("Protocolo da plataforma", c.protocolo) : "") + linha("Produto", c.produto) + linha("Modalidade", c.modalidade) + linha("Quantidade", sacas(k.qtd) + " de 60 kg") + linha("Preço por saca", k.preco ? real(k.preco) : "a definir") + linha("Valor total", k.preco ? real(k.total) : "a definir") +
      linha("Frete", c.frete) + linha("Local de entrega", c.localEntrega) + linha("Período de entrega", dataBR(c.entregaIni) + " a " + dataBR(c.entregaFim)) + linha("Pagamento", dataBR(c.pagamento)) + linha("Observações", c.obs) + "</table>" +
      '<div class="ass"><div>Vendedor</div><div>Comprador</div><div>Rota Agro Corretora</div></div><p><small>Documento gerado pelo painel da Rota Agro Corretora em ' + new Date().toLocaleString("pt-BR") + ".</small></p>" +
      "<script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>");
    w.document.close();
  }

  // ================================================================
  //  IMPRESSOS: ordem de carregamento, relatório geral e por cliente
  // ================================================================
  const ESTILO_IMP = '<style>body{font-family:Segoe UI,Arial,sans-serif;max-width:900px;margin:26px auto;color:#1b231d;padding:0 20px}header{display:flex;align-items:center;gap:16px;border-bottom:3px solid #efbd2e;padding-bottom:12px;margin-bottom:14px}header img{width:62px;border-radius:50%}h1{font-size:21px;margin:0}h2{font-size:14px;margin:20px 0 6px;text-transform:uppercase;letter-spacing:.08em;color:#2f7a34}table{width:100%;border-collapse:collapse;margin:8px 0}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #ddd;font-size:13px;vertical-align:top}thead th{background:#f3efe4;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em}td.n,th.n{text-align:right;white-space:nowrap}tfoot td{font-weight:700;border-top:2px solid #1b231d}.cards{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}.cards div{flex:1;min-width:150px;border:1px solid #ddd;border-left:4px solid #efbd2e;border-radius:8px;padding:10px}.cards b{display:block;font-size:20px}.cards span{font-size:12px;color:#666}.ass{display:flex;gap:40px;margin-top:60px}.ass div{flex:1;border-top:1px solid #333;text-align:center;padding-top:6px;font-size:13px}.linha-preencher{border-bottom:1px solid #999;display:inline-block;min-width:220px;height:18px}small{color:#666}button{margin-top:16px;padding:9px 16px;border-radius:99px;border:0;background:#efbd2e;font-weight:700;cursor:pointer}@media print{button{display:none}}</style>';
  const cabImp = (titulo, sub) => '<header><img src="' + location.href.replace(/admin\.html.*$/, "") + 'img/logo.png" alt=""><div><h1>' + titulo + "</h1><small>Rota Agro Corretora · " + esc(R.cidade || "") + " · " + esc(R.telefoneFixo || "") + " · " + esc(R.email || "") + (sub ? "<br>" + sub : "") + "</small></div></header>";
  const rodImp = () => '<p><small>Gerado pelo painel da Rota Agro Corretora em ' + new Date().toLocaleString("pt-BR") + '.</small></p><button onclick="print()">Imprimir ou salvar em PDF</button>';
  function abrirImp(titulo, html) {
    const w = window.open("", "_blank"); if (!w) return alert("Libere as janelas do navegador para imprimir.");
    w.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(titulo) + "</title>" + ESTILO_IMP + "</head><body>" + html + rodImp() + "</body></html>");
    w.document.close();
  }
  // Ordem de carregamento: o "pedido" de cada carga que sai do contrato
  function ordemCarregamento(c) {
    const k = contas(c), v = cliente(c.vendedorId) || {}, cp = cliente(c.compradorId) || {};
    const qt = prompt("Quantas sacas nesta carga? (falta entregar " + sacas(k.saldo) + ")", k.saldo ? Math.min(k.saldo, 600) : "");
    if (qt === null) return;
    c.ordens = c.ordens || []; const n = c.ordens.length + 1;
    const numero = c.numero + "-OC" + String(n).padStart(2, "0");
    c.ordens.push({ numero, data: hojeISO(), sacas: qt }); salvar();
    const linha = (a, b) => "<tr><th>" + a + "</th><td>" + (b || "—") + "</td></tr>";
    abrirImp("Ordem de carregamento " + numero,
      cabImp("Ordem de carregamento Nº " + esc(numero), "Contrato Nº " + esc(c.numero) + (c.protocolo ? " · protocolo " + esc(c.protocolo) : "")) +
      "<h2>Carga</h2><table>" + linha("Data de emissão", dataBR(hojeISO())) + linha("Produto", esc(c.produto)) + linha("Quantidade desta carga", esc(sacas(num(qt) || 0)) + " de 60 kg (" + esc(Math.round((num(qt) || 0) * 60).toLocaleString("pt-BR")) + " kg)") +
      linha("Saldo do contrato antes desta carga", esc(sacas(k.saldo))) + linha("Frete", esc(c.frete || "")) + linha("Retirar em (origem)", esc([v.fazenda, v.cidade].filter(Boolean).join(" · "))) + linha("Entregar em (destino)", esc(c.localEntrega || cp.cidade || "")) + linha("Prazo de entrega", dataBR(c.entregaIni) + " a " + dataBR(c.entregaFim)) + linha("Condições de qualidade", esc(c.obs || "")) + "</table>" +
      "<h2>Partes</h2><table>" + linha("Vendedor", esc(v.nome || "") + (v.documento ? " · " + esc(v.documento) : "")) + linha("Comprador", esc(cp.nome || "") + (cp.documento ? " · " + esc(cp.documento) : "")) + "</table>" +
      "<h2>Transporte (preencher)</h2><table>" + linha("Transportadora", '<span class="linha-preencher"></span>') + linha("Motorista", '<span class="linha-preencher"></span>') + linha("CPF do motorista", '<span class="linha-preencher"></span>') + linha("Placa do caminhão / carreta", '<span class="linha-preencher"></span>') + linha("Peso na balança / romaneio", '<span class="linha-preencher"></span>') + "</table>" +
      '<div class="ass"><div>Vendedor / armazém</div><div>Motorista</div><div>Rota Agro Corretora</div></div>');
  }
  // linhas de contratos para os relatórios
  function tabelaContratos(lista) {
    const t = { qtd: 0, ent: 0, total: 0, com: 0 };
    const linhas = lista.map((c) => {
      const k = contas(c); t.qtd += k.qtd; t.ent += k.entregue; t.total += k.total; t.com += k.comissao;
      return "<tr><td>" + esc(c.numero || "") + (c.protocolo ? "<br><small>" + esc(c.protocolo) + "</small>" : "") + "</td><td>" + dataBR(c.data) + "</td><td>" + esc(c.produto || "") + "<br><small>" + esc(c.modalidade || "") + "</small></td><td>" + esc(nomeCli(c.vendedorId)) + "</td><td>" + esc(nomeCli(c.compradorId)) + '</td><td class="n">' + sacas(k.qtd) + '</td><td class="n">' + (k.preco ? real(k.preco) : "—") + '</td><td class="n">' + real(k.total) + '</td><td class="n">' + sacas(k.entregue) + '</td><td class="n">' + real(k.comissao) + "<br><small>" + (c.comissaoRecebida ? "recebida" : "a receber") + "</small></td><td>" + esc(SIT_CT[c.situacao] || "") + "</td></tr>";
    }).join("");
    return { t, html: '<table><thead><tr><th>Contrato</th><th>Data</th><th>Grão</th><th>Vendedor</th><th>Comprador</th><th class="n">Sacas</th><th class="n">Preço/sc</th><th class="n">Valor</th><th class="n">Entregue</th><th class="n">Comissão</th><th>Situação</th></tr></thead><tbody>' + (linhas || '<tr><td colspan="11">Nenhum contrato no período.</td></tr>') +
      '</tbody><tfoot><tr><td colspan="5">Total (' + lista.length + " contrato(s))</td><td class=\"n\">" + sacas(t.qtd) + '</td><td></td><td class="n">' + real(t.total) + '</td><td class="n">' + sacas(t.ent) + '</td><td class="n">' + real(t.com) + "</td><td></td></tr></tfoot></table>" };
  }
  function cartoesTotais(lista, t) {
    const rec = lista.filter((c) => c.comissaoRecebida).reduce((s, c) => s + contas(c).comissao, 0);
    const porGrao = {}; lista.forEach((c) => { porGrao[c.produto] = (porGrao[c.produto] || 0) + contas(c).qtd; });
    return '<div class="cards"><div><b>' + lista.length + "</b><span>negócios</span></div><div><b>" + sacas(t.qtd) + "</b><span>sacas negociadas</span></div><div><b>" + real(t.total) + "</b><span>valor movimentado</span></div><div><b>" + real(t.com) + "</b><span>comissão total</span></div><div><b>" + real(rec) + "</b><span>comissão recebida</span></div><div><b>" + real(t.com - rec) + "</b><span>comissão a receber</span></div></div>" +
      (Object.keys(porGrao).length ? "<p><small>Por grão: " + Object.entries(porGrao).map(([g, q]) => esc(g) + " " + sacas(q)).join(" · ") + "</small></p>" : "");
  }
  function relatorioGeral() {
    const op = prompt("Relatório de qual período?\n1 = este mês\n2 = este ano\n3 = tudo", "1"); if (op === null) return;
    const hoje = hojeISO(), mes = hoje.slice(0, 7), ano = hoje.slice(0, 4);
    const filtro = op.trim() === "1" ? (c) => (c.data || "").startsWith(mes) : op.trim() === "2" ? (c) => (c.data || "").startsWith(ano) : () => true;
    const nomeP = op.trim() === "1" ? new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) : op.trim() === "2" ? "ano de " + ano : "todo o período";
    const lista = D.contratos.filter((c) => c.situacao !== "cancelado" && filtro(c)).sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    const tb = tabelaContratos(lista);
    abrirImp("Relatório geral " + nomeP, cabImp("Relatório geral de negócios", "Período: " + esc(nomeP)) + cartoesTotais(lista, tb.t) + "<h2>Contratos</h2>" + tb.html);
  }
  function relatorioCliente(cli) {
    const lista = D.contratos.filter((c) => c.situacao !== "cancelado" && (c.vendedorId === cli.id || c.compradorId === cli.id)).sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    const tb = tabelaContratos(lista);
    const linha = (a, b) => b ? "<tr><th>" + a + "</th><td>" + esc(b) + "</td></tr>" : "";
    abrirImp("Relatório " + cli.nome, cabImp("Relatório do cliente: " + esc(cli.nome)) +
      "<h2>Cadastro</h2><table>" + linha("Tipo", { produtor: "Produtor", comprador: "Comprador", ambos: "Produtor e comprador" }[cli.tipo]) + linha("Cidade", cli.cidade) + linha("Fazenda / empresa", cli.fazenda) + linha("Documento", cli.documento) + linha("WhatsApp", cli.telefone) + linha("Grãos", cli.produtos) + linha("Área / volume", cli.area) + "</table>" +
      cartoesTotais(lista, tb.t) + "<h2>Negócios com a Rota</h2>" + tb.html);
  }

  // ================================================================
  //  CLIENTES (funil)
  // ================================================================
  let filtroCl = "todos";
  function telaClientes() {
    const tipos = { todos: "Todos", produtor: "Produtores", comprador: "Compradores" };
    $("#cl-filtros").innerHTML = Object.entries(tipos).map(([k, v]) => '<button class="chip' + (k === filtroCl ? " ativo" : "") + '" data-f="' + k + '">' + v + "</button>").join(" ");
    $$("#cl-filtros .chip").forEach((b) => (b.onclick = () => { filtroCl = b.dataset.f; telaClientes(); }));
    const q = $("#cl-busca").value.toLowerCase();
    const lista = D.clientes.filter((c) => (filtroCl === "todos" || c.tipo === filtroCl || c.tipo === "ambos") &&
      (!q || [c.nome, c.cidade, c.fazenda, c.produtos].join(" ").toLowerCase().includes(q)));
    $("#cl-funil").innerHTML = Object.entries(ETAPAS).map(([k, v]) => {
      const cs = lista.filter((c) => (c.etapa || "novo") === k);
      return '<div class="coluna" data-etapa="' + k + '"><h3>' + v + "<span>" + cs.length + "</span></h3>" +
        cs.map((c) => {
          const n = D.contratos.filter((x) => x.vendedorId === c.id || x.compradorId === c.id).length;
          return '<div class="cartao" data-id="' + c.id + '" draggable="true"><b>' + esc(c.nome) + (c.exemplo ? ' <span class="tag tag--exemplo">Ex.</span>' : "") + "</b><span>" + esc({ produtor: "Produtor", comprador: "Comprador", ambos: "Produtor e comprador" }[c.tipo] || "") + (c.cidade ? " · " + esc(c.cidade) : "") + "</span>" +
            (c.produtos ? "<br><span>" + esc(c.produtos) + "</span>" : "") + (n ? "<br><span>" + n + " contrato(s)</span>" : "") + "</div>";
        }).join("") + "</div>";
    }).join("");
    $$("#cl-funil .cartao").forEach((el) => {
      el.onclick = () => formCliente(cliente(el.dataset.id));
      el.ondragstart = (e) => e.dataTransfer.setData("text", el.dataset.id);
    });
    $$("#cl-funil .coluna").forEach((col) => {
      col.ondragover = (e) => e.preventDefault();
      col.ondrop = (e) => { e.preventDefault(); const c = cliente(e.dataTransfer.getData("text")); if (c) { c.etapa = col.dataset.etapa; salvar(); telaClientes(); } };
    });
  }
  $("#cl-busca").oninput = telaClientes;
  $("#cl-novo").onclick = () => formCliente();
  function formCliente(c) {
    const novo = !c;
    c = c || { id: id(), tipo: "produtor", etapa: "novo", criado: hojeISO(), historico: [] };
    const cts = D.contratos.filter((x) => x.vendedorId === c.id || x.compradorId === c.id);
    const corpo = '<div class="grade">' + campo("Nome", inp("nome", c.nome || "", "autofocus")) + campo("Tipo", sel("tipo", { produtor: "Produtor (vende)", comprador: "Comprador", ambos: "Os dois" }, c.tipo)) + campo("Etapa", sel("etapa", ETAPAS, c.etapa || "novo")) + "</div>" +
      '<div class="grade">' + campo("WhatsApp", inp("telefone", c.telefone || "", 'inputmode="tel"')) + campo("Cidade", inp("cidade", c.cidade || "")) + campo("Fazenda / empresa", inp("fazenda", c.fazenda || "")) + campo("CPF / CNPJ / IE", inp("documento", c.documento || "")) + "</div>" +
      '<div class="grade">' + campo("Grãos que trabalha", inp("produtos", c.produtos || "", 'placeholder="Ex.: soja e milho"')) + campo("Área / volume por safra", inp("area", c.area || "", 'placeholder="Ex.: 800 ha · 40 mil sc"')) + "</div>" +
      campo("Observações", '<textarea name="obs" rows="2">' + esc(c.obs || "") + "</textarea>") +
      '<p class="secao-j">Histórico de conversas</p><ul class="hist">' + ((c.historico || []).slice().reverse().map((h) => "<li><small>" + dataBR(h.data) + "</small>" + esc(h.texto) + "</li>").join("") || '<li><small>Nada anotado ainda.</small></li>') + "</ul>" +
      campo("Anotar conversa de hoje", '<input name="_nota" placeholder="Ex.: quer vender 5 mil sc de milho em março">') +
      (cts.length ? '<p class="secao-j">Contratos</p>' + cts.map((x) => '<p class="sub">Nº ' + esc(x.numero) + " · " + esc(x.produto) + " · " + sacas(num(x.sacas)) + " · " + SIT_CT[x.situacao] + "</p>").join("") : "");
    const tel = soNum(c.telefone);
    abrirJanela(novo ? "Novo cliente" : c.nome, corpo, [
      ...(novo ? [] : [{ t: "Excluir", cls: "bt--leve bt--perigo", f: () => { if (cts.length) return alert("Este cliente tem contratos. Exclua os contratos antes."); if (confirm("Excluir " + c.nome + "?")) { D.clientes = D.clientes.filter((x) => x !== c); salvar(); fecharJanela(); telaClientes(); } } }]),
      ...(tel ? [{ t: "WhatsApp", cls: "bt--verde", f: () => window.open("https://wa.me/" + tel, "_blank") }] : []),
      ...(novo ? [] : [{ t: "Relatório do cliente", f: () => relatorioCliente(c) }]),
      { t: "Cancelar", cls: "bt--leve", f: fecharJanela },
      { t: "Salvar", cls: "bt--ouro", f: () => {
        const o = lerForm(); if (!o.nome) return alert("Escreva o nome.");
        const nota = o._nota; delete o._nota;
        Object.assign(c, o);
        if (nota) (c.historico = c.historico || []).push({ data: hojeISO(), texto: nota });
        if (!D.clientes.includes(c)) D.clientes.push(c);
        salvar(); fecharJanela(); avisar("Cliente salvo."); telaAtual();
      } }
    ]);
  }

  // ================================================================
  //  OPORTUNIDADES (lotes do site)
  // ================================================================
  function telaLotes() {
    const box = $("#lt-lista");
    if (!D.lotes.length) { box.innerHTML = '<div class="vazio">Nenhuma oportunidade. Cadastre lotes que a mesa está comprando ou vendendo: eles aparecem no site com o botão "Tenho interesse".</div>'; return; }
    box.innerHTML = "";
    D.lotes.slice().reverse().forEach((l) => {
      const el = document.createElement("div"); el.className = "item";
      el.innerHTML = '<div><div class="item__tit">' + (l.tipo === "compro" ? "Compro" : "Vendo") + " · " + esc(l.produto) + " · " + esc(l.quantidade || "") +
        ' <span class="tag tag--' + (l.situacao === "ativo" ? "ativo" : l.situacao === "fechado" ? "pago" : "oculto") + '">' + ({ ativo: "No ar", fechado: "Negócio fechado", oculto: "Fora do site" }[l.situacao]) + "</span>" + (l.exemplo ? '<span class="tag tag--exemplo">Exemplo</span>' : "") + "</div>" +
        '<div class="item__info">' + [l.modalidade, l.local, l.entrega, l.preco].filter(Boolean).map(esc).join(" · ") + "</div></div>" +
        '<div class="item__acoes">' + (l.situacao !== "fechado" ? '<button class="bt bt--mini" data-a="fechar">Fechou!</button>' : "") +
        '<button class="bt bt--mini" data-a="vis">' + (l.situacao === "oculto" ? "Pôr no site" : "Tirar do site") + '</button><button class="bt bt--mini bt--ouro" data-a="ed">Editar</button></div>';
      el.querySelector('[data-a="ed"]').onclick = () => formLote(l);
      el.querySelector('[data-a="vis"]').onclick = () => { l.situacao = l.situacao === "oculto" ? "ativo" : "oculto"; salvar(); telaLotes(); agendarPublicacao(); };
      const fb = el.querySelector('[data-a="fechar"]'); if (fb) fb.onclick = () => { l.situacao = "fechado"; salvar(); telaLotes(); agendarPublicacao(); roboAvisa("fechado:" + l.id, "Marcado como NEGÓCIO FECHADO no site."); };
      box.appendChild(el);
    });
  }
  $("#lt-novo").onclick = () => formLote();
  function formLote(l) {
    const novo = !l;
    l = l || { id: id(), tipo: "vendo", produto: "Milho", modalidade: "Físico", situacao: "ativo", criado: hojeISO() };
    const corpo = '<div class="grade">' + campo("Tipo", sel("tipo", { vendo: "Vendo (oferta)", compro: "Compro (procura)" }, l.tipo)) + campo("Grão", sel("produto", opsGraos(), l.produto)) + campo("Modalidade", sel("modalidade", { "Físico": "Físico", "Futuro": "Futuro" }, l.modalidade)) + "</div>" +
      '<div class="grade">' + campo("Quantidade", inp("quantidade", l.quantidade || "", 'placeholder="Ex.: 3.000 sacas"')) + campo("Local", inp("local", l.local || "", 'placeholder="Ex.: Coromandel – MG"')) + campo("Entrega", inp("entrega", l.entrega || "", 'placeholder="Ex.: imediata, março/27"')) + "</div>" +
      '<div class="grade">' + campo("Preço (em branco = a combinar)", inp("preco", l.preco || "", 'placeholder="Ex.: R$ 60,00/sc"')) + campo("Situação", sel("situacao", { ativo: "No ar", fechado: "Negócio fechado", oculto: "Fora do site" }, l.situacao)) + "</div>" +
      campo("Observação curta", inp("obs", l.obs || "", 'placeholder="Ex.: umidade 13%, ensacado"'));
    abrirJanela(novo ? "Nova oportunidade" : "Editar oportunidade", corpo, [
      ...(novo ? [] : [{ t: "Excluir", cls: "bt--leve bt--perigo", f: () => { if (confirm("Excluir?")) { D.lotes = D.lotes.filter((x) => x !== l); salvar(); fecharJanela(); telaLotes(); agendarPublicacao(); } } }]),
      { t: "Cancelar", cls: "bt--leve", f: fecharJanela },
      { t: "Salvar", cls: "bt--ouro", f: () => { Object.assign(l, lerForm()); if (!D.lotes.includes(l)) D.lotes.push(l); salvar(); fecharJanela(); telaLotes(); agendarPublicacao(); if (novo && l.situacao === "ativo") roboAvisa("lote:" + l.id, "Oportunidade salva."); else avisar("Oportunidade salva."); } }
    ]);
  }

  // ================================================================
  //  COTAÇÕES
  // ================================================================
  function telaCotacoes() {
    const t = $("#cot-tabela");
    t.innerHTML = '<div class="cot__linha cot__cab"><span>Grão</span><span>Unidade</span><span>Praça</span><span>Preço</span><span></span></div>' +
      D.cotacoes.map((c, i) => [c, i]).sort((a, b) => (a[0].praca || "").localeCompare(b[0].praca || "") || a[1] - b[1]).map(([c, i]) => '<div class="cot__linha" data-i="' + i + '"><input data-k="produto" value="' + esc(c.produto) + '"><input data-k="unidade" value="' + esc(c.unidade) + '"><input data-k="praca" value="' + esc(c.praca) + '"><input data-k="valor" value="' + esc(c.valor) + '" placeholder="sob consulta"><button class="bt bt--mini bt--leve" data-del title="Remover">×</button></div>').join("");
    $$(".cot__linha[data-i]", t).forEach((row) => {
      const c = D.cotacoes[+row.dataset.i];
      $$("input", row).forEach((el) => (el.oninput = () => { c[el.dataset.k] = el.value; salvar(); }));
      $("[data-del]", row).onclick = () => { D.cotacoes.splice(+row.dataset.i, 1); salvar(); telaCotacoes(); };
    });
    $("#cot-info").textContent = D.cotacoesAtualizadasEm ? "Última publicação: " + D.cotacoesAtualizadasEm : "Ainda não publicado.";
  }
  $("#cot-mais").onclick = () => { D.cotacoes.push({ produto: "", unidade: "saca 60 kg", praca: "Coromandel", valor: "" }); salvar(); telaCotacoes(); };
  $("#cot-praca").onclick = () => {
    const c = prompt("Nome da cidade (praça):"); if (!c) return;
    ["Milho", "Soja", "Sorgo", "Trigo"].forEach((g) => D.cotacoes.push({ produto: g, unidade: "saca 60 kg", praca: c.trim(), valor: "" }));
    salvar(); telaCotacoes();
  };
  $("#cot-salvar").onclick = () => {
    const d = new Date();
    D.cotacoesAtualizadasEm = d.toLocaleDateString("pt-BR") + ", " + d.toLocaleTimeString("pt-BR").slice(0, 5);
    salvar(); telaCotacoes();
    if (ghConf()) publicarNoSite();
    roboAvisa("cotacoes", ghConf() ? "Cotações publicadas." : "Cotações salvas neste aparelho.");
  };

  // ================================================================
  //  SITE NO AR (GitHub) — mesmo jeito das imobiliárias
  // ================================================================
  function ghConf() { try { return JSON.parse(localStorage.getItem(GH_CHAVE) || "null"); } catch (e) { return null; } }
  function ghStatus(t, tipo) { const p = $("#gh-status"); p.textContent = t; p.className = "sub " + (tipo || ""); }
  async function ghApi(conf, caminho, opcoes) {
    const r = await fetch("https://api.github.com/repos/" + conf.dono + "/" + conf.repo + caminho, Object.assign({}, opcoes, {
      headers: { Authorization: "Bearer " + conf.chave, Accept: "application/vnd.github+json", "Content-Type": "application/json" }
    }));
    if (r.status === 404 && (!opcoes || !opcoes.method)) return null;
    if (!r.ok) throw new Error(r.status === 401 ? "chave recusada" : r.status === 403 ? "a chave não tem permissão de escrever" : r.status === 404 ? "site (repositório) não encontrado" : "GitHub respondeu " + r.status);
    return r.json();
  }
  function paraBase64(texto) {
    const bytes = new TextEncoder().encode(texto); let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  let filaGh = Promise.resolve();
  function ghGravar(conf, arquivo, base64, mensagem) {
    const vez = filaGh.then(async () => {
      const atual = await ghApi(conf, "/contents/" + arquivo);
      return ghApi(conf, "/contents/" + arquivo, { method: "PUT", body: JSON.stringify({ message: mensagem, content: base64, sha: atual ? atual.sha : undefined }) });
    });
    filaGh = vez.catch(() => {});
    return vez;
  }
  let timerPub = null;
  function agendarPublicacao() { if (!ghConf()) return; clearTimeout(timerPub); timerPub = setTimeout(publicarNoSite, 800); }
  async function publicarNoSite() {
    const conf = ghConf(); if (!conf) { ghStatus("Ligue o site primeiro (preencha os 3 campos).", "erro"); return; }
    ghStatus("Publicando no site…");
    try {
      const pub = {
        em: Date.now(),
        cotacoesAtualizadasEm: D.cotacoesAtualizadasEm,
        cotacoes: D.cotacoes.filter((c) => c.produto),
        lotes: D.lotes.filter((l) => !l.exemplo && l.situacao !== "oculto").map(({ id, tipo, produto, quantidade, modalidade, local, entrega, preco, obs, situacao }) => ({ id, tipo, produto, quantidade, modalidade, local, entrega, preco, obs, situacao }))
      };
      const js = "// Escrito pelo painel da Rota Agro Corretora em " + new Date().toLocaleString("pt-BR") + ". Não edite à mão.\nwindow.ROTA_PUB = " + JSON.stringify(pub) + ";\n";
      await ghGravar(conf, "publicado.js", paraBase64(js), "Cotações e oportunidades atualizadas pelo painel");
      ghStatus("✔ No ar! O site mostra a mudança em até 1 minuto (" + new Date().toLocaleTimeString("pt-BR").slice(0, 5) + ").", "ok");
      avisar("Publicado no site.");
    } catch (e) { ghStatus("Não publicou: " + e.message + ". O que você fez está guardado neste aparelho.", "erro"); }
  }
  (function prepararGithub() {
    const c = ghConf();
    if (c) { $("#gh-dono").value = c.dono; $("#gh-repo").value = c.repo; $("#gh-chave").value = "••••••••"; ghStatus("✔ Site ligado: " + c.dono + "/" + c.repo + ". Cotações e oportunidades vão para o site sozinhas.", "ok"); }
    $("#gh-ligar").onclick = async () => {
      const antigo = ghConf();
      let chave = $("#gh-chave").value.trim(); if (chave === "••••••••" && antigo) chave = antigo.chave;
      const conf = { dono: $("#gh-dono").value.trim(), repo: $("#gh-repo").value.trim(), chave };
      if (!conf.dono || !conf.repo || !conf.chave) { ghStatus("Preencha usuário, nome do site e chave.", "erro"); return; }
      ghStatus("Conferindo…");
      try {
        const info = await ghApi(conf, ""); if (!info) throw new Error("site (repositório) não encontrado");
        if (info.permissions && !info.permissions.push) throw new Error("a chave não tem permissão de escrever");
        localStorage.setItem(GH_CHAVE, JSON.stringify(conf)); $("#gh-chave").value = "••••••••";
        publicarNoSite();
      } catch (e) { ghStatus("Não ligou: " + e.message + ".", "erro"); }
    };
    $("#gh-publicar").onclick = publicarNoSite;
    $("#gh-desligar").onclick = () => { if (confirm("Tirar a chave deste aparelho? O site continua no ar.")) { localStorage.removeItem(GH_CHAVE); $("#gh-chave").value = ""; ghStatus("Desligado neste aparelho. O site continua no ar."); } };
  })();

  // ---------------- cópia de segurança ----------------
  $("#bk-baixar").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: "application/json" }));
    a.download = "rota-painel-" + hojeISO() + ".json"; a.click();
    avisar("Cópia baixada.");
  };
  $("#bk-restaurar").onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((t) => {
      try { const d = JSON.parse(t); if (!d.contratos || !d.clientes) throw 0; if (!confirm("Trocar os dados deste aparelho pelos da cópia?")) return; localStorage.setItem(CHAVE, t); D = carregar(); avisar("Cópia restaurada."); irPara("hoje"); }
      catch (x) { alert("Esse arquivo não é uma cópia do painel da Rota."); }
    });
  };

  // ---------------- senha simples do painel ----------------
  const hash = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("rota:" + t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  $("#senha-salvar").onclick = async () => {
    const s = $("#senha-nova").value;
    if (!s) { localStorage.removeItem(SENHA_CHAVE); avisar("Painel sem senha."); return; }
    localStorage.setItem(SENHA_CHAVE, await hash(s)); $("#senha-nova").value = ""; avisar("Senha salva neste aparelho.");
  };
  if (localStorage.getItem(SENHA_CHAVE) && !sessionStorage.getItem("rota_ok")) {
    $("#trava").hidden = false; setTimeout(() => $("#trava-senha").focus(), 50);
    $("#trava-form").onsubmit = async (e) => {
      e.preventDefault();
      if ((await hash($("#trava-senha").value)) === localStorage.getItem(SENHA_CHAVE)) { sessionStorage.setItem("rota_ok", "1"); $("#trava").hidden = true; }
      else $("#trava-erro").hidden = false;
    };
  }

  // ---------------- exemplos para demonstração ----------------
  $("#demo-carregar").onclick = () => {
    if (D.clientes.some((c) => c.exemplo)) return avisar("Os exemplos já estão carregados.");
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    const cl = [
      { nome: "Fazenda Boa Vista (exemplo)", tipo: "produtor", etapa: "cliente", cidade: "Coromandel", produtos: "Soja e milho", area: "650 ha", telefone: "" },
      { nome: "Sítio Santa Rita (exemplo)", tipo: "produtor", etapa: "proposta", cidade: "Guarda-Mor", produtos: "Milho", area: "120 ha", telefone: "" },
      { nome: "Cerealista Exemplo Ltda", tipo: "comprador", etapa: "cliente", cidade: "Patos de Minas", produtos: "Milho, sorgo", telefone: "" },
      { nome: "Fábrica de Ração Exemplo", tipo: "comprador", etapa: "conversando", cidade: "Patrocínio", produtos: "Milho, sorgo", telefone: "" },
      { nome: "Produtor Novo (exemplo)", tipo: "produtor", etapa: "novo", cidade: "Vazante", produtos: "Soja", telefone: "" }
    ].map((c, i) => Object.assign({ id: "ex" + i, exemplo: true, criado: d(-20), historico: [{ data: d(-9 + i), texto: "Contato de exemplo." }] }, c));
    D.clientes.push(...cl);
    D.contratos.push(
      { id: "exc1", exemplo: true, numero: "EX1/" + new Date().getFullYear(), data: d(-12), vendedorId: "ex0", compradorId: "ex2", produto: "Milho", modalidade: "Físico", sacas: "5000", preco: "", frete: "FOB", localEntrega: "Fazenda Boa Vista", entregaIni: d(-10), entregaFim: d(4), pagamento: d(10), comissaoTipo: "R$/saca", comissaoValor: "", situacao: "em_entrega", entregas: [{ data: d(-5), sacas: "3200", romaneio: "EX-101" }], obs: "Contrato de exemplo: preencha preço e comissão para ver os cálculos." },
      { id: "exc2", exemplo: true, numero: "EX2/" + new Date().getFullYear(), data: d(-3), vendedorId: "ex1", compradorId: "ex3", produto: "Milho", modalidade: "Futuro", sacas: "2000", preco: "", frete: "CIF", localEntrega: "Patrocínio", entregaIni: d(60), entregaFim: d(90), pagamento: d(95), comissaoTipo: "%", comissaoValor: "", situacao: "fechado", entregas: [], obs: "" }
    );
    D.lotes.push({ id: "exl1", exemplo: true, tipo: "vendo", produto: "Soja", quantidade: "(exemplo) 3.000 sacas", modalidade: "Físico", local: "Coromandel – MG", entrega: "imediata", preco: "", situacao: "ativo", criado: hojeISO() });
    salvar(); avisar("Exemplos carregados. Eles nunca vão para o site."); irPara("hoje");
  };
  $("#demo-apagar").onclick = () => {
    D.clientes = D.clientes.filter((c) => !c.exemplo); D.contratos = D.contratos.filter((c) => !c.exemplo); D.lotes = D.lotes.filter((l) => !l.exemplo);
    salvar(); avisar("Exemplos apagados."); irPara("hoje");
  };


  // ================================================================
  //  ROBÔ DE POSTAGEM (arte 1080x1350 + legenda + Meta)
  // ================================================================
  const tela = $("#post-tela"), cx = tela.getContext("2d");
  const logoImg = new Image(); logoImg.src = "img/logo.png";
  let dolarHoje = null, legN = 0;
  fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL").then((r) => r.json()).then((j) => (dolarHoje = j.USDBRL)).catch(() => {});
  const fone = (t) => { const d = String(t || "").replace(/\D/g, ""); return d.length === 11 ? "(" + d.slice(0, 2) + ") " + d[2] + " " + d.slice(3, 7) + "-" + d.slice(7) : t; };

  function opcoesPost() {
    const o = [{ v: "cotacoes", t: "Cotações do dia" }];
    D.lotes.filter((l) => l.situacao === "ativo").forEach((l) => o.push({ v: "lote:" + l.id, t: "Oportunidade: " + (l.tipo === "compro" ? "Compro " : "Vendo ") + l.produto + " " + (l.quantidade || "") }));
    D.lotes.filter((l) => l.situacao === "fechado").forEach((l) => o.push({ v: "fechado:" + l.id, t: "Negócio fechado: " + l.produto + " " + (l.quantidade || "") }));
    return o;
  }
  function telaRedes(escolha) {
    const sel = $("#post-escolha"), atual = escolha || sel.value || "cotacoes";
    sel.innerHTML = opcoesPost().map((o) => '<option value="' + esc(o.v) + '">' + esc(o.t) + "</option>").join("");
    sel.value = [...sel.options].some((o) => o.value === atual) ? atual : "cotacoes";
    legN = 0; desenharPost();
  }
  $("#post-escolha").onchange = () => { legN = 0; desenharPost(); };
  const itemPost = () => { const v = $("#post-escolha").value || "cotacoes"; const [tipo, lid] = v.split(":"); return { tipo, l: D.lotes.find((x) => x.id === lid) }; };

  function fundo() {
    const g = cx.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, "#0c140e"); g.addColorStop(1, "#16301f");
    cx.fillStyle = g; cx.fillRect(0, 0, 1080, 1350);
    // grãos de milho ao fundo
    cx.fillStyle = "rgba(239,189,46,.06)";
    for (let y = 40; y < 1350; y += 46) for (let x = (y / 46) % 2 ? 0 : 23; x < 1080; x += 46) { cx.beginPath(); cx.ellipse(x, y, 13, 16, 0, 0, 7); cx.fill(); }
    // faixa verde e dourada
    cx.fillStyle = "#2f7a34"; cx.fillRect(0, 1210, 1080, 140);
    cx.fillStyle = "#efbd2e"; cx.fillRect(0, 1202, 1080, 8);
    // logo e marca
    if (logoImg.complete) cx.drawImage(logoImg, 70, 60, 130, 130);
    cx.fillStyle = "#fff"; cx.font = "800 54px Manrope, Arial"; cx.fillText("ROTA", 222, 122);
    cx.fillStyle = "#efbd2e"; cx.font = "800 26px Manrope, Arial"; cx.fillText("AGRO CORRETORA", 224, 160);
    // rodapé
    cx.fillStyle = "#fff"; cx.font = "800 38px Manrope, Arial"; cx.fillText("WhatsApp " + fone(R.whatsapp), 70, 1272);
    cx.font = "600 28px Manrope, Arial"; cx.fillStyle = "#e9f3e6"; cx.fillText("@" + (R.instagram || "") + "  ·  " + (R.telefoneFixo || ""), 70, 1315);
  }
  function rotulo(t, x, y, cor, corTxt) {
    cx.font = "800 30px Manrope, Arial"; const w = cx.measureText(t).width + 48;
    cx.fillStyle = cor; cx.beginPath(); cx.roundRect(x, y, w, 58, 29); cx.fill();
    cx.fillStyle = corTxt; cx.fillText(t, x + 24, y + 40);
  }
  function desenharPost() {
    const { tipo, l } = itemPost();
    fundo();
    cx.textBaseline = "alphabetic";
    if (tipo === "cotacoes") {
      rotulo("COTAÇÕES DO DIA", 70, 250, "#efbd2e", "#0c140e");
      cx.fillStyle = "rgba(244,239,228,.75)"; cx.font = "600 32px Manrope, Arial";
      cx.fillText(new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }), 70, 370);
      let y = 450;
      D.cotacoes.filter((c) => c.produto).slice(0, 6).forEach((c) => {
        cx.fillStyle = "rgba(255,255,255,.06)"; cx.beginPath(); cx.roundRect(60, y, 960, 110, 22); cx.fill();
        cx.fillStyle = "#fff"; cx.font = "700 46px Fraunces, Georgia"; cx.fillText(c.produto, 100, y + 64);
        cx.fillStyle = "rgba(244,239,228,.6)"; cx.font = "600 24px Manrope, Arial"; cx.fillText((c.unidade || "") + " · " + (c.praca || ""), 100, y + 96);
        cx.textAlign = "right"; cx.fillStyle = c.valor ? "#efbd2e" : "rgba(244,239,228,.7)"; cx.font = c.valor ? "700 52px Fraunces, Georgia" : "700 32px Manrope, Arial";
        cx.fillText(c.valor || "sob consulta", 985, y + 70); cx.textAlign = "left";
        y += 126;
      });
      if (dolarHoje) { cx.fillStyle = "#fff"; cx.font = "700 34px Manrope, Arial"; cx.fillText("Dólar comercial: R$ " + Number(dolarHoje.bid).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }), 70, Math.min(y + 50, 1160)); }
    } else if (l) {
      const fechado = tipo === "fechado";
      rotulo(fechado ? "NEGÓCIO FECHADO" : "⚠ ALERTA DE ROTA", 70, 250, fechado ? "#2f7a34" : "#efbd2e", fechado ? "#fff" : "#0c140e");
      cx.fillStyle = "rgba(244,239,228,.8)"; cx.font = "800 40px Manrope, Arial";
      cx.fillText((l.tipo === "compro" ? "COMPRAMOS" : "VENDEMOS") + " · " + (l.modalidade || "").toUpperCase(), 70, 400);
      cx.fillStyle = "#fff"; cx.font = "700 170px Fraunces, Georgia"; cx.fillText(l.produto, 62, 570);
      if (l.quantidade) { cx.fillStyle = "#efbd2e"; cx.font = "700 72px Fraunces, Georgia"; cx.fillText(l.quantidade, 70, 670); }
      let y = 770;
      [["Local", l.local], ["Entrega", l.entrega], ["Preço", l.preco || "a combinar"], ["Obs.", l.obs]].filter((x) => x[1]).forEach(([k, v]) => {
        cx.fillStyle = "rgba(244,239,228,.55)"; cx.font = "700 30px Manrope, Arial"; cx.fillText(k.toUpperCase(), 70, y);
        cx.fillStyle = "#fff"; cx.font = "600 40px Manrope, Arial"; cx.fillText(String(v).slice(0, 34), 290, y); y += 72;
      });
      if (fechado) {
        cx.save(); cx.translate(780, 330); cx.rotate(-0.2);
        cx.strokeStyle = "#e05a47"; cx.lineWidth = 10; cx.beginPath(); cx.roundRect(-210, -70, 420, 140, 18); cx.stroke();
        cx.fillStyle = "#e05a47"; cx.font = "900 58px Manrope, Arial"; cx.textAlign = "center"; cx.fillText("FECHADO", 0, 22); cx.restore();
        cx.fillStyle = "#fff"; cx.font = "700 44px Fraunces, Georgia"; cx.fillText("Mais um negócio seguro pela Rota.", 70, 1140);
      } else { cx.fillStyle = "#fff"; cx.font = "700 44px Fraunces, Georgia"; cx.fillText("Interessou? Chame antes que feche.", 70, 1140); }
    }
    $("#post-legenda").value = legendaPost();
  }
  function legendaPost() {
    const { tipo, l } = itemPost();
    const tags = "\n\n#rotaagrocorretora #graos #milho #soja #sorgo #trigo #agro #coromandel #altoparanaiba #agronegocio";
    const assina = "\n\n🌽 Rota Agro Corretora\n🤝🏾 Solução em Agronegócio!\n📲 WhatsApp " + fone(R.whatsapp) + "\n📞 " + (R.telefoneFixo || "");
    if (tipo === "cotacoes") {
      const g = ["📊 Cotações do dia na nossa região!", "📈 Como está o mercado hoje? Confira!", "🌾 Preço do dia para quem quer vender bem!"][legN % 3];
      const linhas = D.cotacoes.filter((c) => c.produto).map((c) => "• " + c.produto + " (" + (c.praca || "") + "): " + (c.valor || "sob consulta")).join("\n");
      return g + "\n\n" + linhas + (dolarHoje ? "\n• Dólar: R$ " + Number(dolarHoje.bid).toLocaleString("pt-BR", { minimumFractionDigits: 3 }) : "") + "\n\nPreços de referência. Peça a cotação do seu lote!" + assina + tags;
    }
    if (!l) return "";
    if (tipo === "fechado") {
      const g = ["✅ Negócio fechado!", "🤝🏾 Mais um negócio seguro e rentável!", "🎯 Sua produção tem destino certo!"][legN % 3];
      return g + "\n\n" + l.produto + (l.quantidade ? " · " + l.quantidade : "") + (l.local ? " · " + l.local : "") + "\n\nObrigado pela confiança, produtor e parceiro! Quer ser o próximo? Fale com a gente." + assina + tags;
    }
    const g = ["⚠️ Alerta de Rota! Aproveite a oportunidade!", "🔥 Oportunidade quente na mesa da Rota!", "📢 Tem negócio bom saindo agora!"][legN % 3];
    return g + "\n\n" + (l.tipo === "compro" ? "COMPRAMOS " : "VENDEMOS ") + l.produto + " (" + (l.modalidade || "") + ")\n" +
      [l.quantidade && "📦 " + l.quantidade, l.local && "📍 " + l.local, l.entrega && "🚚 Entrega: " + l.entrega, "💰 " + (l.preco || "Preço a combinar")].filter(Boolean).join("\n") +
      "\n\nChame no WhatsApp antes que feche!" + assina + tags;
  }
  $("#post-outra").onclick = () => { legN++; $("#post-legenda").value = legendaPost(); };
  $("#post-copiar").onclick = async () => { await navigator.clipboard.writeText($("#post-legenda").value); avisar("Legenda copiada."); };
  $("#post-baixar").onclick = () => { const a = document.createElement("a"); a.download = "rota-post-" + hojeISO() + ".jpg"; a.href = tela.toDataURL("image/jpeg", 0.92); a.click(); };

  const META_CHAVE = "rota_meta", GRAPH = "https://graph.facebook.com/v21.0/";
  function metaConf() { try { return JSON.parse(localStorage.getItem(META_CHAVE) || "null"); } catch (e) { return null; } }
  function metaStatus(t, tipo) { const p = $("#meta-status"); p.textContent = t; p.className = "sub " + (tipo || ""); }
  async function graph(caminho, params, metodo) {
    const conf = metaConf();
    const corpo = new URLSearchParams(Object.assign({ access_token: conf.chave }, params));
    const r = await fetch(GRAPH + caminho + (metodo === "GET" ? "?" + corpo : ""), metodo === "GET" ? {} : { method: "POST", body: corpo });
    const j = await r.json();
    if (j.error) throw new Error(j.error.error_user_msg || j.error.message);
    return j;
  }
  async function postarNasRedes() {
    const meta = metaConf(), gh = ghConf();
    if (!meta) throw new Error("redes não ligadas");
    if (!gh) throw new Error("o site precisa estar ligado ao GitHub para guardar a arte");
    const nome = "posts/" + Date.now().toString(36) + ".jpg";
    await ghGravar(gh, nome, tela.toDataURL("image/jpeg", 0.9).split(",")[1], "Arte de post");
    const url = "https://raw.githubusercontent.com/" + gh.dono + "/" + gh.repo + "/" + (gh.ramo || "main") + "/" + nome;
    const texto = $("#post-legenda").value;
    if (meta.ig) {
      const criado = await graph(meta.ig + "/media", { image_url: url, caption: texto });
      for (let n = 0; ; n++) { try { await graph(meta.ig + "/media_publish", { creation_id: criado.id }); break; } catch (e) { if (n >= 5) throw e; await new Promise((r) => setTimeout(r, 3000)); } }
    }
    if (meta.fb) await graph(meta.fb + "/photos", { url, message: texto });
  }
  // Chamado quando algo é publicado no site: monta o post e, se ligado, posta sozinho.
  async function roboAvisa(escolha, msg) {
    irPara("redes"); telaRedes(escolha);
    const aviso = $("#aviso-robo"); aviso.hidden = false;
    const meta = metaConf();
    if (meta && meta.auto && ghConf()) {
      aviso.textContent = "🤖 " + msg + " Postando sozinho no Instagram e no Facebook…";
      await new Promise((r) => setTimeout(r, 400));
      try { await postarNasRedes(); aviso.textContent = "🤖 " + msg + " ✔ Postado nas redes."; }
      catch (e) { aviso.textContent = "🤖 " + msg + " ⚠ Não postou sozinho (" + e.message + "). Confira e toque em \"Publicar nas redes\"."; }
    } else aviso.textContent = "🤖 " + msg + " O robô já montou o post: confira e toque em \"Publicar nas redes\".";
  }
  $("#post-publicar").onclick = async () => {
    if (metaConf() && ghConf()) {
      avisar("Postando nas redes…");
      try { await postarNasRedes(); avisar("✔ Postado nas redes."); return; }
      catch (e) { if (!confirm("Não postou sozinho (" + e.message + "). Quer publicar do jeito manual?")) return; }
    }
    const texto = $("#post-legenda").value;
    try { await navigator.clipboard.writeText(texto); } catch (e) {}
    const blob = await new Promise((r) => tela.toBlob(r, "image/jpeg", 0.92));
    const arq = new File([blob], "rota-post.jpg", { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [arq] })) { try { await navigator.share({ files: [arq], text: texto }); } catch (e) { return; } }
    else { const a = document.createElement("a"); a.download = arq.name; a.href = URL.createObjectURL(blob); a.click(); window.open("https://www.instagram.com/", "_blank", "noopener"); }
    avisar("Arte baixada e legenda copiada: cole no Instagram e publique.");
  };
  (function prepararMeta() {
    const c = metaConf();
    if (c) { $("#meta-ig").value = c.ig || ""; $("#meta-fb").value = c.fb || ""; $("#meta-chave").value = "••••••••"; $("#meta-auto").checked = !!c.auto; metaStatus("✔ Redes ligadas" + (c.nome ? ": " + c.nome : "") + ".", "ok"); }
    $("#meta-auto").onchange = () => { const k = metaConf(); if (k) { k.auto = $("#meta-auto").checked; localStorage.setItem(META_CHAVE, JSON.stringify(k)); } };
    $("#meta-ligar").onclick = async () => {
      const antigo = metaConf();
      let chave = $("#meta-chave").value.trim(); if (chave === "••••••••" && antigo) chave = antigo.chave;
      const conf = { ig: $("#meta-ig").value.trim(), fb: $("#meta-fb").value.trim(), chave, auto: $("#meta-auto").checked };
      if (!(conf.ig || conf.fb) || !conf.chave) { metaStatus("Preencha o ID do Instagram (ou da página) e a chave.", "erro"); return; }
      metaStatus("Conferindo…"); localStorage.setItem(META_CHAVE, JSON.stringify(conf));
      try {
        const info = conf.ig ? await graph(conf.ig, { fields: "username" }, "GET") : await graph(conf.fb, { fields: "name" }, "GET");
        conf.nome = info.username ? "@" + info.username : info.name; localStorage.setItem(META_CHAVE, JSON.stringify(conf));
        $("#meta-chave").value = "••••••••";
        metaStatus("✔ Redes ligadas: " + conf.nome + "." + (ghConf() ? "" : " Falta ligar o site ao GitHub para postar sozinho."), "ok");
      } catch (e) { if (antigo) localStorage.setItem(META_CHAVE, JSON.stringify(antigo)); else localStorage.removeItem(META_CHAVE); metaStatus("Não ligou: " + e.message, "erro"); }
    };
    $("#meta-desligar").onclick = () => { if (confirm("Tirar a chave da Meta deste aparelho?")) { localStorage.removeItem(META_CHAVE); $("#meta-chave").value = ""; metaStatus("Desligado neste aparelho."); } };
  })();
  if (document.fonts) document.fonts.ready.then(() => { if (!$("#aba-redes").hidden) desenharPost(); });
  logoImg.onload = () => { if (!$("#aba-redes").hidden) desenharPost(); };

  // ================================================================
  //  PEDIDOS DO SITE (mensagem do WhatsApp com o código #ROTA)
  // ================================================================
  function lerPedido(t) {
    if (!/#ROTA/i.test(t)) return null;
    const pega = (rot) => { const m = t.match(new RegExp("•\\s*" + rot + ":\\s*(.+)", "i")); return m ? m[1].trim() : ""; };
    const nome = (t.match(/Sou\s+(.+?)\s+e quero/i) || [])[1] || "";
    const tipo = /quero\s+COMPRAR/i.test(t) ? "comprar" : "vender";
    return { nome, tipo, produto: pega("Produto"), qtd: pega("Quantidade"), local: pega("Local"), quando: pega("Quando"), obs: pega("Obs\\."), telefone: pega("WhatsApp") };
  }
  $("#ped-ler").onclick = () => {
    const p = lerPedido($("#ped-texto").value), box = $("#ped-resultado");
    if (!p || !p.nome) { box.innerHTML = '<div class="ped-erro">Não achei o código #ROTA nessa mensagem. Copie a mensagem inteira que chegou pelo site.</div>'; return; }
    let c = D.clientes.find((x) => x.nome.toLowerCase() === p.nome.toLowerCase() || (p.telefone && soNum(x.telefone) === soNum(p.telefone)));
    const novoCli = !c;
    if (!c) { c = { id: id(), nome: p.nome, tipo: p.tipo === "comprar" ? "comprador" : "produtor", etapa: "novo", criado: hojeISO(), historico: [], cidade: p.local, telefone: p.telefone, produtos: p.produto }; D.clientes.push(c); }
    (c.historico = c.historico || []).push({ data: hojeISO(), texto: "Pedido pelo site: quer " + p.tipo + " " + p.produto + (p.qtd ? " (" + p.qtd + ")" : "") + (p.quando ? ", " + p.quando : "") + (p.obs ? ". " + p.obs : "") });
    if (c.etapa === "novo" || c.etapa === "parado") c.etapa = "conversando";
    const l = { id: id(), tipo: p.tipo === "comprar" ? "compro" : "vendo", produto: p.produto || "Outro", quantidade: p.qtd, modalidade: /safra/i.test(p.quando) ? "Futuro" : "Físico", local: p.local, entrega: p.quando, preco: "", obs: p.obs, situacao: "oculto", criado: hojeISO(), clienteId: c.id };
    D.lotes.push(l);
    D.pedidos.unshift({ data: hojeISO(), nome: p.nome, resumo: p.tipo + " " + p.produto + " " + (p.qtd || ""), clienteId: c.id, loteId: l.id });
    salvar(); $("#ped-texto").value = "";
    box.innerHTML = '<div class="ped-ok">✔ ' + (novoCli ? "Cliente novo cadastrado: " : "Cliente já existia, anotado no histórico: ") + "<b>" + esc(c.nome) + "</b><br>✔ Oportunidade criada (fora do site): " + esc(l.tipo === "compro" ? "Compro " : "Vendo ") + esc(l.produto) + " " + esc(l.quantidade || "") +
      '<div class="linha-bt"><button class="bt bt--ouro" id="ped-pub">Pôr essa oportunidade no site</button><button class="bt" id="ped-cli">Abrir cliente</button></div></div>';
    $("#ped-pub").onclick = () => { l.situacao = "ativo"; salvar(); agendarPublicacao(); roboAvisa("lote:" + l.id, "Oportunidade no site."); };
    $("#ped-cli").onclick = () => { irPara("clientes"); formCliente(c); };
    telaPedidos(true);
  };
  function telaPedidos(manter) {
    if (!manter) $("#ped-resultado").innerHTML = "";
    $("#ped-lista").innerHTML = D.pedidos.length ? D.pedidos.slice(0, 30).map((p) => '<div class="item"><div><div class="item__tit">' + esc(p.nome) + '</div><div class="item__info">' + dataBR(p.data) + " · quer " + esc(p.resumo) + "</div></div></div>").join("")
      : '<p class="sub">Nenhum pedido colado ainda.</p>';
  }

  function telaAtual() { irPara(($(".abas button.ativa") || {}).dataset ? $(".abas button.ativa").dataset.aba : "hoje"); }

  // ---------------- negócios fechados na Plataforma Rota viram contrato aqui ----------------
  (function importarDaPlataforma() {
    let pend = [];
    try { pend = JSON.parse(localStorage.getItem("rota_importar_contratos") || "[]"); } catch (e) {}
    if (!pend.length) return;
    const acharCliente = (p, tipo) => {
      if (!p || !p.nome) return "";
      let c = D.clientes.find((x) => (p.id && x.plataformaId === p.id) || x.nome.toLowerCase() === p.nome.toLowerCase());
      if (!c) { c = { id: id(), nome: p.nome, tipo: p.tipo || tipo, etapa: "cliente", telefone: p.telefone || "", cidade: p.cidade || "", documento: p.documento || "", criado: hojeISO(), historico: [], plataformaId: p.id }; D.clientes.push(c); }
      else c.etapa = "cliente";
      (c.historico = c.historico || []).push({ data: hojeISO(), texto: "Negócio fechado pela Plataforma Rota" });
      return c.id;
    };
    pend.forEach((n) => {
      D.contratos.push({ id: id(), numero: proximoNumero(), data: n.data || hojeISO(), produto: n.produto, modalidade: n.modalidade, frete: n.frete, sacas: n.sacas, preco: n.preco,
        localEntrega: n.localEntrega, obs: "Plataforma Rota. " + (n.obs || ""), comissaoTipo: n.comissaoTipo || "R$/saca", comissaoValor: n.comissaoValor || "", protocolo: n.protocolo || "", situacao: "fechado", entregas: [],
        vendedorId: acharCliente(n.vendedor, "produtor"), compradorId: acharCliente(n.comprador, "comprador") });
    });
    salvar(); localStorage.removeItem("rota_importar_contratos");
    setTimeout(() => avisar(pend.length + " negócio(s) da Plataforma Rota viraram contrato. Confira a comissão."), 400);
  })();

  const inicio = location.hash.slice(1);
  irPara(["hoje", "contratos", "clientes", "lotes", "cotacoes", "redes", "pedidos", "config"].includes(inicio) ? inicio : "hoje");
})();

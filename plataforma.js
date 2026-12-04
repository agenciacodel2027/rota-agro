(function () {
  "use strict";
  // =====================================================================
  //  PLATAFORMA ROTA — mesa de negócios online dos clientes da Rota Agro
  //  Com plataforma-config.js preenchido: banco Supabase (login de verdade).
  //  Sem ele: MODO DEMONSTRAÇÃO, com dados de exemplo guardados só no aparelho.
  // =====================================================================
  const R = window.ROTA || {};
  const CFG = window.ROTA_NUVEM || {};
  const NUVEM = !!(CFG.url && CFG.chave && window.supabase);
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = (v) => { if (typeof v === "number") return v; const n = parseFloat(String(v == null ? "" : v).replace(/\./g, "").replace(",", ".")); return isNaN(n) ? null : n; };
  const fmt = (n, c) => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
  const real = (n) => "R$ " + fmt(n, 2);
  const sc = (n) => Math.round(n).toLocaleString("pt-BR") + " sc";
  const hoje = () => new Date().toISOString().slice(0, 10);
  const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "");
  const quando = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "agora" : m < 60 ? "há " + m + " min" : m < 1440 ? "há " + Math.round(m / 60) + " h" : "há " + Math.round(m / 1440) + " dia(s)"; };
  const zapRota = String(R.whatsapp || "").replace(/\D/g, "");
  const linkZap = (msg, n) => "https://wa.me/" + (n ? (String(n).replace(/\D/g, "").length <= 11 ? "55" : "") + String(n).replace(/\D/g, "") : "55" + zapRota) + "?text=" + encodeURIComponent(msg);
  const GRAOS = ["Milho", "Soja", "Sorgo", "Trigo", "Feijão"];
  const CIDADES = (R.atuacao || []).map((c) => c.cidade);
  const SIT_OF = { analise: "Em conferência", aberta: "Na mesa", fechada: "Negócio fechado", cancelada: "Cancelada" };
  const SIT_PR = { enviada: "Enviada", contraproposta: "Contraproposta da Rota", aceita: "Aceita", recusada: "Recusada", fechada: "Negócio fechado" };
  // sacas de 60 kg por bushel: soja e trigo 27,2 kg/bu; milho e sorgo 25,4 kg/bu
  const BU_POR_SACA = { Soja: 60 / 27.2155, Trigo: 60 / 27.2155, Milho: 60 / 25.4012, Sorgo: 60 / 25.4012 };

  let EU = null, OFERTAS = [], PROPOSTAS = [], PERFIS = [], TELA = "mesa";
  const filtro = { lado: "", produto: "", modalidade: "", cidade: "" };

  // ---------------------------------------------------------------
  //  BANCO — modo demonstração (localStorage)
  // ---------------------------------------------------------------
  const DKEY = "rota_plataforma_demo", DEU = "rota_plataforma_demo_eu";
  function semente() {
    const d = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
    const fut = (dias) => new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10);
    const perfis = [
      { id: "eq1", nome: "Emanuel de Paula", telefone: "34998889570", cidade: "Coromandel", tipo: "ambos", aprovado: true, equipe: true, criado_em: d(400) },
      { id: "c1", nome: "Fazenda Boa Vista (exemplo)", telefone: "34999990001", cidade: "Coromandel", tipo: "produtor", aprovado: true, equipe: false, criado_em: d(90) },
      { id: "c2", nome: "Cerealista Triângulo (exemplo)", telefone: "34999990002", cidade: "Patrocínio", tipo: "comprador", aprovado: true, equipe: false, criado_em: d(60) },
      { id: "c3", nome: "Sítio Santa Rita (exemplo)", telefone: "34999990003", cidade: "Guarda-Mor", tipo: "produtor", aprovado: true, equipe: false, criado_em: d(40) },
      { id: "c4", nome: "João Pedro Alves (exemplo)", telefone: "34999990004", cidade: "Lagamar", tipo: "produtor", aprovado: false, equipe: false, criado_em: d(0.2) }
    ];
    const o = (id, autor, lado, produto, sacas, preco, modalidade, entrega, cidade, frete, obs, sit, dias, rota) =>
      ({ id, autor, lado, produto, sacas, preco, modalidade, entrega, cidade, frete, obs, validade: fut(10), situacao: sit, da_rota: !!rota, criado_em: d(dias), exemplo: true });
    const ofertas = [
      o(1, "c1", "venda", "Milho", 3000, 61.5, "fisico", "Imediata", "Coromandel", "FOB", "Umidade 13%, ardidos até 3%. Armazenado em silo.", "aberta", 0.3),
      o(2, "c3", "venda", "Soja", 1800, 148, "fisico", "Imediata", "Guarda-Mor", "FOB", "Padrão exportação.", "aberta", 1),
      o(3, "c2", "compra", "Milho", 10000, 63, "fisico", "Até 20 dias", "Patrocínio", "CIF", "Compra para ração. Entregue na fábrica.", "aberta", 0.6),
      o(4, "eq1", "venda", "Soja", 5000, 152.5, "futuro", "Março/2027", "Patos de Minas", "FOB", "Safra nova, trava de preço com a Rota.", "aberta", 2, true),
      o(5, "c1", "venda", "Sorgo", 1200, null, "fisico", "Imediata", "Coromandel", "FOB", "Aceito proposta.", "aberta", 3),
      o(6, "eq1", "compra", "Trigo", 2500, 84, "futuro", "Setembro/2027", "Monte Carmelo", "CIF", "Moinho da região. Pagamento em 15 dias.", "aberta", 1.5, true),
      o(7, "c3", "venda", "Milho", 2000, 60, "futuro", "Julho/2027", "Guarda-Mor", "FOB", "Milho safrinha.", "analise", 0.1),
      o(8, "c1", "venda", "Soja", 1500, 146, "fisico", "Imediata", "Coromandel", "FOB", "", "fechada", 8)
    ];
    const propostas = [
      { id: 1, oferta_id: 1, autor: "c2", preco: 60.5, sacas: 3000, obs: "Busco na fazenda essa semana.", situacao: "contraproposta", contra_preco: 61, resposta: "O produtor topa R$ 61,00 retirando até sexta.", criado_em: d(0.2), atualizado_em: d(0.1), exemplo: true },
      { id: 2, oferta_id: 2, autor: "c2", preco: 146, sacas: 1800, obs: "", situacao: "enviada", criado_em: d(0.5), atualizado_em: d(0.5), exemplo: true },
      { id: 3, oferta_id: 3, autor: "c1", preco: 63, sacas: 3000, obs: "Fechado no preço.", no_preco: true, situacao: "enviada", criado_em: d(0.05), atualizado_em: d(0.05), exemplo: true },
      { id: 4, oferta_id: 8, autor: "c2", preco: 146, sacas: 1500, obs: "", situacao: "fechada", criado_em: d(8), atualizado_em: d(7), exemplo: true }
    ];
    return { perfis, ofertas, propostas, seq: 100 };
  }
  const ldb = () => { try { return JSON.parse(localStorage.getItem(DKEY)) || semente(); } catch (e) { return semente(); } };
  const sdb = (db) => localStorage.setItem(DKEY, JSON.stringify(db));
  const Demo = {
    async sessao() { const db = ldb(); sdb(db); return db.perfis.find((p) => p.id === localStorage.getItem(DEU)) || null; },
    async entrarComo(papel) { localStorage.setItem(DEU, { cliente: "c1", comprador: "c2", equipe: "eq1" }[papel]); },
    async entrar() { throw new Error("No modo demonstração, use os botões de entrada acima."); },
    async cadastrar(d) {
      const db = ldb(); const p = { id: "c" + ++db.seq, nome: d.nome, telefone: d.telefone, cidade: d.cidade, tipo: d.tipo, documento: d.documento, aprovado: false, equipe: false, criado_em: new Date().toISOString() };
      db.perfis.push(p); sdb(db); localStorage.setItem(DEU, p.id);
    },
    async recuperar() { throw new Error("No modo demonstração não há senha."); },
    async sair() { localStorage.removeItem(DEU); },
    async ofertas() {
      const db = ldb();
      return db.ofertas.filter((o) => EU.equipe || o.autor === EU.id || ["aberta", "fechada"].includes(o.situacao));
    },
    async salvarOferta(o) {
      const db = ldb();
      if (o.id) { const i = db.ofertas.findIndex((x) => x.id === o.id); db.ofertas[i] = Object.assign(db.ofertas[i], o, { atualizado_em: new Date().toISOString() }); }
      else db.ofertas.push(Object.assign(o, { id: ++db.seq, autor: EU.id, criado_em: new Date().toISOString(), situacao: EU.equipe ? "aberta" : "analise", da_rota: !!EU.equipe }));
      sdb(db); return o;
    },
    async propostas() { const db = ldb(); return db.propostas.filter((p) => EU.equipe || p.autor === EU.id); },
    async enviarProposta(p) { const db = ldb(); db.propostas.push(Object.assign(p, { id: ++db.seq, autor: EU.id, situacao: "enviada", criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() })); sdb(db); return p; },
    async atualizarProposta(id, c) { const db = ldb(); const p = db.propostas.find((x) => x.id === id); Object.assign(p, c, { atualizado_em: new Date().toISOString() }); sdb(db); },
    async perfis() { return ldb().perfis; },
    async atualizarPerfil(id, c) { const db = ldb(); Object.assign(db.perfis.find((p) => p.id === id), c); sdb(db); }
  };

  // ---------------------------------------------------------------
  //  BANCO — Supabase (login de verdade)
  // ---------------------------------------------------------------
  const sb = NUVEM ? window.supabase.createClient(CFG.url, CFG.chave) : null;
  const ERROS = { "Invalid login credentials": "E-mail ou senha não conferem.", "Email not confirmed": "Confirme o e-mail pelo link que mandamos (veja também o spam).", "User already registered": "Este e-mail já tem cadastro. Use Entrar ou Esqueci minha senha." };
  const ok = ({ data, error }) => { if (error) throw new Error(ERROS[error.message] || error.message); return data; };
  const Nuvem = {
    async sessao() {
      const s = ok(await sb.auth.getSession()).session; if (!s) return null;
      return ok(await sb.from("perfis").select("*").eq("id", s.user.id).maybeSingle());
    },
    async entrar(email, senha) { ok(await sb.auth.signInWithPassword({ email, password: senha })); },
    async cadastrar(d) {
      ok(await sb.auth.signUp({ email: d.email, password: d.senha, options: { emailRedirectTo: location.href.split("#")[0],
        data: { nome: d.nome, telefone: d.telefone, cidade: d.cidade, tipo: d.tipo, documento: d.documento } } }));
    },
    async recuperar(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] })); },
    async sair() { await sb.auth.signOut(); },
    async ofertas() { return ok(await sb.from("ofertas").select("*").order("criado_em", { ascending: false }).limit(500)); },
    async salvarOferta(o) {
      const c = Object.assign({}, o); delete c.id;
      if (o.id) ok(await sb.from("ofertas").update(c).eq("id", o.id));
      else return ok(await sb.from("ofertas").insert(Object.assign(c, { situacao: EU.equipe ? "aberta" : "analise", da_rota: !!EU.equipe })).select().single());
    },
    async propostas() { return ok(await sb.from("propostas").select("*").order("atualizado_em", { ascending: false }).limit(500)); },
    async enviarProposta(p) { return ok(await sb.from("propostas").insert(p).select().single()); },
    async atualizarProposta(id, c) { ok(await sb.from("propostas").update(c).eq("id", id)); },
    async perfis() { return EU.equipe ? ok(await sb.from("perfis").select("*").order("criado_em", { ascending: false })) : [EU]; },
    async atualizarPerfil(id, c) { ok(await sb.from("perfis").update(c).eq("id", id)); }
  };
  const B = NUVEM ? Nuvem : Demo;

  // ---------------------------------------------------------------
  //  utilidades de tela
  // ---------------------------------------------------------------
  let tt;
  function avisar(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(tt); tt = setTimeout(() => (el.hidden = true), 3200); }
  const J = $("#janela");
  function janela(titulo, corpo, botoes) {
    $("#janela-titulo").textContent = titulo; $("#janela-corpo").innerHTML = corpo;
    const pe = $("#janela-pe"); pe.innerHTML = "";
    botoes.forEach((b) => { const el = document.createElement("button"); el.type = "button"; el.className = "bt " + (b.cls || ""); el.textContent = b.t;
      el.onclick = async () => { if (!b.f) return J.close(); el.disabled = true; try { if ((await b.f()) !== false) J.close(); } catch (e) { alert(e.message); } el.disabled = false; }; pe.appendChild(el); });
    J.showModal();
  }
  const ler = () => { const o = {}; $$("#janela-corpo [name]").forEach((el) => (o[el.name] = el.type === "checkbox" ? (el.checked ? el.value : "") : el.value.trim())); return o; };
  const campo = (rot, html) => '<label class="campo"><span>' + rot + "</span>" + html + "</label>";
  const opcoes = (lista, val) => lista.map((x) => { const [v, t] = Array.isArray(x) ? x : [x, x]; return '<option value="' + esc(v) + '"' + (String(v) === String(val) ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("");
  const nomeDe = (id) => (PERFIS.find((p) => p.id === id) || {}).nome || "Cliente";
  const perfilDe = (id) => PERFIS.find((p) => p.id === id) || {};
  const ofertaDe = (id) => OFERTAS.find((o) => o.id === id);

  // referência de mercado (mercado.json do robô de preços)
  function referencia(produto) {
    const m = window.ROTA_MERCADO; if (!m) return null;
    const ind = ((m.fisico || {}).indicadores || []).find((x) => x.produto === produto);
    if (ind) return { rot: "CEPEA " + ind.praca.replace("Porto de ", ""), valor: ind.valor };
    const ch = ((m.futuro || {}).chicago_agora || []).find((x) => x.produto === produto);
    if (ch && m.dolar && BU_POR_SACA[produto]) return { rot: "paridade Chicago", valor: ch.valor * m.dolar.valor * BU_POR_SACA[produto] };
    return null;
  }

  // ---------------------------------------------------------------
  //  ENTRADA, CADASTRO E SESSÃO
  // ---------------------------------------------------------------
  function mostrar(qual) { ["entrada", "espera", "app"].forEach((t) => ($("#tela-" + t).hidden = t !== qual)); document.body.dataset.tela = qual; }
  function avisoEntrada(t, bom) { const el = $("#entrada-aviso"); el.textContent = t; el.hidden = !t; el.classList.toggle("aviso--bom", !!bom); }

  $$(".abas-entrada button").forEach((b) => (b.onclick = () => {
    $$(".abas-entrada button").forEach((x) => x.classList.toggle("ativa", x === b));
    $("#f-entrar").hidden = b.dataset.f !== "entrar"; $("#f-cadastro").hidden = b.dataset.f !== "cadastro"; avisoEntrada("");
  }));
  $$("[data-demo]").forEach((b) => (b.onclick = async () => { await Demo.entrarComo(b.dataset.demo); iniciar(); }));
  $("#f-entrar").onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    if (!NUVEM) return avisoEntrada("No modo demonstração, use os botões de entrada acima.");
    try { avisoEntrada("Entrando…", true); await B.entrar(f.get("email").trim(), f.get("senha")); iniciar(); } catch (er) { avisoEntrada(er.message); }
  };
  $("#f-cadastro").onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); Object.keys(f).forEach((k) => (f[k] = String(f[k]).trim()));
    if (!f.nome || !f.telefone || !f.cidade) return avisoEntrada("Preencha nome, WhatsApp e cidade.");
    if (NUVEM && (!f.email || (f.senha || "").length < 6)) return avisoEntrada("Preencha o e-mail e uma senha com pelo menos 6 letras ou números.");
    try {
      await B.cadastrar(f);
      if (NUVEM) { const s = await B.sessao(); if (!s) { avisoEntrada("Pronto! Mandamos um link para " + f.email + ". Abra o e-mail, confirme e depois entre aqui.", true); e.target.reset(); return; } }
      iniciar();
    } catch (er) { avisoEntrada(er.message); }
  };
  $("#esqueci").onclick = async () => {
    const email = $("#f-entrar [name=email]").value.trim();
    if (!email) return avisoEntrada("Escreva seu e-mail no campo acima e toque de novo em Esqueci minha senha.");
    try { await B.recuperar(email); avisoEntrada("Mandamos um link para trocar a senha em " + email + ".", true); } catch (er) { avisoEntrada(er.message); }
  };
  $$("[data-sair]").forEach((b) => (b.onclick = async () => { await B.sair(); EU = null; iniciar(); }));
  if (NUVEM) sb.auth.onAuthStateChange((ev) => {
    if (ev === "PASSWORD_RECOVERY") setTimeout(() => janela("Crie sua nova senha", campo("Nova senha (mínimo 6)", '<input name="senha" type="password" minlength="6" autocomplete="new-password">'),
      [{ t: "Salvar senha", cls: "bt--ouro", f: async () => { const s = ler().senha; if (s.length < 6) { alert("Use pelo menos 6 letras ou números."); return false; } ok(await sb.auth.updateUser({ password: s })); avisar("Senha trocada."); iniciar(); } }]), 300);
  });

  async function iniciar() {
    try { EU = await B.sessao(); } catch (e) { EU = null; }
    $("#demo-aviso").hidden = NUVEM; $("#selo-demo").hidden = NUVEM;
    $("#f-entrar").hidden = !NUVEM && false;
    if (!EU) { mostrar("entrada"); return; }
    if (!EU.aprovado && !EU.equipe) {
      $("#espera-zap").href = linkZap("Olá! Acabei de me cadastrar na Plataforma Rota (" + EU.nome + ", " + (EU.cidade || "") + "). Pode liberar meu acesso?");
      mostrar("espera"); return;
    }
    mostrar("app");
    $("#eu-nome").textContent = EU.nome.split(" ")[0] + (EU.equipe ? " · equipe Rota" : "");
    $("#zap-corretor").href = linkZap("Olá! Estou na Plataforma Rota e quero falar com o corretor.");
    await carregar();
    ir(location.hash.slice(1) || "mesa");
  }

  async function carregar() {
    try {
      [OFERTAS, PROPOSTAS, PERFIS] = await Promise.all([B.ofertas(), B.propostas(), B.perfis()]);
    } catch (e) { avisar("Sem conexão com a plataforma agora. Tentando de novo…"); }
    montarMenu();
  }

  // ---------------------------------------------------------------
  //  MENU
  // ---------------------------------------------------------------
  function montarMenu() {
    const pendProp = PROPOSTAS.filter((p) => (EU.equipe ? p.situacao === "enviada" : p.situacao === "contraproposta")).length;
    const itens = [["mesa", "Mesa de negócios", 0]];
    if (EU.equipe) itens.push(["analise", "Conferir ofertas", OFERTAS.filter((o) => o.situacao === "analise").length]);
    else itens.push(["minhas", "Minhas ofertas", 0]);
    itens.push(["propostas", EU.equipe ? "Propostas" : "Minhas propostas", pendProp], ["mercado", "Mercado físico e futuro", 0]);
    if (EU.equipe) itens.push(["cadastros", "Clientes", PERFIS.filter((p) => !p.aprovado && !p.equipe).length]);
    $("#menu").innerHTML = itens.map(([k, t, n]) => '<button type="button" data-t="' + k + '"' + (k === TELA ? ' class="ativa"' : "") + ">" + t + (n ? "<b>" + n + "</b>" : "") + "</button>").join("");
    $$("#menu button").forEach((b) => (b.onclick = () => ir(b.dataset.t)));
  }
  function ir(t) {
    if (!$("#t-" + t)) t = "mesa";
    TELA = t; $$(".tela").forEach((s) => (s.hidden = s.id !== "t-" + t));
    $$("#menu button").forEach((b) => b.classList.toggle("ativa", b.dataset.t === t));
    history.replaceState(null, "", "#" + t);
    ({ mesa: telaMesa, minhas: telaMinhas, propostas: telaPropostas, mercado: telaMercado, cadastros: telaCadastros, analise: telaAnalise })[t]();
  }

  // ---------------------------------------------------------------
  //  CARTÃO DE OFERTA
  // ---------------------------------------------------------------
  // ---------------------------------------------------------------
  //  PROTOCOLO: toda negociação tem número, mesmo sendo tudo online
  //  oferta RT-2026-0007 · proposta RT-2026-0007-P12
  // ---------------------------------------------------------------
  const protOf = (o) => o && o.id ? "RT-" + String(o.criado_em || new Date().toISOString()).slice(0, 4) + "-" + String(o.id).padStart(4, "0") : "";
  const protPr = (p) => { const o = ofertaDe(p.oferta_id); return (o ? protOf(o) : "RT-" + String(p.criado_em || "").slice(0, 4) + "-" + String(p.oferta_id).padStart(4, "0")) + "-P" + p.id; };
  const dataHora = (iso) => iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  function comprovante(tipo, o, p) {
    const prot = p ? protPr(p) : protOf(o);
    const preco = p ? (p.contra_preco || p.preco) : o.preco, sacas = p ? p.sacas : o.sacas;
    const sit = p ? SIT_PR[p.situacao] : SIT_OF[o.situacao];
    const linhas = [
      ["Protocolo", prot], ["Tipo", tipo], ["Situação", sit],
      ["Registrado em", dataHora((p || o).criado_em)], ["Última atualização", dataHora((p || o).atualizado_em || (p || o).criado_em)],
      ["Operação", (o.lado === "venda" ? "Venda" : "Compra") + " de " + o.produto + " · " + (o.modalidade === "futuro" ? "mercado futuro, entrega " + (o.entrega || "") : o.modalidade === "barter" ? "troca de grão por insumo" + (o.insumo ? " (" + o.insumo + ")" : "") : "mercado físico, " + (o.entrega || "imediata"))],
      ["Quantidade", sc(sacas)], ["Preço por saca", preco ? real(preco) : "a combinar"], ["Valor total", preco ? real(preco * sacas) : "a combinar"],
      ["Local", o.cidade + " · " + (o.frete === "CIF" ? "CIF (entregue no destino)" : "FOB (retira no local)")],
      ["Cliente", EU.equipe ? (p ? nomeDe(p.autor) : o.da_rota ? "Rota Agro Corretora" : nomeDe(o.autor)) : EU.nome],
      ["Condições", [o.obs, p && p.obs].filter(Boolean).join(" · ") || "—"]
    ];
    const w = window.open("", "_blank"); if (!w) { alert("Libere as janelas do navegador para ver o comprovante."); return; }
    w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comprovante ' + esc(prot) + '</title><style>' +
      'body{font-family:Arial,sans-serif;color:#1b231d;max-width:640px;margin:30px auto;padding:0 20px}h1{font-size:20px;margin:0}' +
      '.cab{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #efbd2e;padding-bottom:12px;margin-bottom:18px}' +
      '.prot{font-size:22px;font-weight:800;color:#2f7a34}table{width:100%;border-collapse:collapse}td{padding:8px 6px;border-bottom:1px solid #e3dccb;vertical-align:top}' +
      'td:first-child{color:#6b7368;width:38%;font-size:14px}.rod{margin-top:22px;font-size:12px;color:#6b7368}button{margin-top:18px;padding:10px 18px;border-radius:99px;border:0;background:#efbd2e;font-weight:700;cursor:pointer}@media print{button{display:none}}</style></head><body>' +
      '<div class="cab"><div><h1>Rota Agro Corretora</h1><div>Comprovante de negociação · Plataforma Rota</div></div><div class="prot">' + esc(prot) + "</div></div><table>" +
      linhas.map(([k, v]) => "<tr><td>" + esc(k) + "</td><td>" + esc(v) + "</td></tr>").join("") + "</table>" +
      '<p class="rod">Registro eletrônico da Plataforma Rota, emitido em ' + esc(dataHora(new Date().toISOString())) + '. Guarde o número do protocolo: ele identifica esta negociação em qualquer conversa com a Rota e vai para o contrato quando o negócio fechar.' + (R.whatsapp ? " Dúvidas: WhatsApp (" + esc(String(R.whatsapp).slice(0, 2)) + ") " + esc(String(R.whatsapp).slice(2)) + "." : "") + "</p>" +
      '<button onclick="print()">Imprimir ou salvar em PDF</button></body></html>');
    w.document.close();
  }

  const MOD = (o) => o.modalidade === "futuro" ? "Futuro · " + (o.entrega || "") : o.modalidade === "barter" ? "Troca por insumo" + (o.entrega ? " · " + o.entrega : "") : "Físico · " + (o.entrega || "Imediata");
  function cartaoOferta(o, modo) {
    const ref = o.preco ? referencia(o.produto) : null;
    const dif = ref ? o.preco - ref.valor : null;
    const meu = o.autor === EU.id;
    const props = PROPOSTAS.filter((p) => p.oferta_id === o.id);
    const quem = EU.equipe ? (o.da_rota ? "Oferta da Rota" : esc(nomeDe(o.autor))) : o.da_rota ? "Oferta da Rota" : meu ? "Sua oferta" : (o.lado === "venda" ? "Produtor" : "Comprador") + " de " + esc(o.cidade);
    const el = document.createElement("article");
    el.className = "oferta oferta--" + o.lado + (o.situacao === "fechada" ? " oferta--fechada" : "");
    el.innerHTML =
      '<header><span class="lado">' + (o.lado === "venda" ? "Vende" : "Compra") + "</span>" +
      '<span class="modal' + (o.modalidade === "barter" ? " modal--barter" : "") + '">' + esc(MOD(o)) + "</span>" +
      '<span class="prot">' + protOf(o) + "</span>" + (["aberta", "fechada"].includes(o.situacao) ? '<span class="selo-rota" title="A equipe da Rota conferiu o cadastro e a oferta antes de soltar na mesa">✔ Conferida pela Rota</span>' : "") + (o.exemplo ? '<span class="tag">exemplo</span>' : "") + (o.situacao !== "aberta" ? '<span class="tag tag--' + o.situacao + '">' + SIT_OF[o.situacao] + "</span>" : "") + "</header>" +
      '<h3><span>' + esc(o.produto) + "</span> " + sc(o.sacas) + "</h3>" +
      '<p class="preco">' + (o.preco ? real(o.preco) + "<small>/saca</small>" : "Preço a combinar") + "</p>" +
      (ref ? '<p class="ref">' + esc(ref.rot) + " " + real(ref.valor) + ' · <b class="' + (dif >= 0 ? "acima" : "abaixo") + '">' + real(Math.abs(dif)) + (dif >= 0 ? " acima" : " abaixo") + "</b></p>" : "") +
      '<ul class="dados"><li>📍 ' + esc(o.cidade) + "</li><li>🚚 " + (o.frete === "CIF" ? "CIF · entregue no destino" : "FOB · retira no local") + "</li>" + (o.validade ? "<li>⏳ vale até " + dataBR(o.validade) + "</li>" : "") + "</ul>" +
      (o.obs ? '<p class="obs">' + esc(o.obs) + "</p>" : "") +
      '<footer><span class="quem">' + quem + " · " + quando(o.criado_em) + (EU.equipe && props.length ? " · " + props.length + " proposta(s)" : "") + "</span><div class=\"acoes\"></div></footer>";
    const ac = $(".acoes", el);
    const bt = (t, cls, f) => { const b = document.createElement("button"); b.type = "button"; b.className = "bt " + cls; b.textContent = t; b.onclick = f; ac.appendChild(b); };
    if (o.situacao === "aberta" && !meu && !EU.equipe) {
      if (o.preco) bt(o.lado === "venda" ? "Comprar no preço" : "Vender no preço", "bt--ouro", () => fecharNoPreco(o));
      bt("Fazer proposta", "", () => formProposta(o));
    }
    if (EU.equipe) {
      if (o.situacao === "analise") { bt("Soltar na mesa", "bt--ouro", () => mudarOferta(o, { situacao: "aberta" }, "Oferta na mesa.")); bt("Recusar", "bt--leve", () => mudarOferta(o, { situacao: "cancelada" }, "Oferta recusada.")); }
      if (!o.da_rota) bt("WhatsApp", "bt--leve", () => window.open(linkZap("Olá, " + nomeDe(o.autor).split(" ")[0] + "! Sobre sua oferta de " + sc(o.sacas) + " de " + o.produto + " na Plataforma Rota:", perfilDe(o.autor).telefone), "_blank"));
      if (o.situacao === "aberta") bt("Encerrar", "bt--leve", () => mudarOferta(o, { situacao: "cancelada" }, "Oferta encerrada."));
      bt("Editar", "bt--leve", () => formOferta(o));
    } else if (meu && ["analise", "aberta"].includes(o.situacao)) {
      bt("Editar", "bt--leve", () => formOferta(o));
      bt("Cancelar", "bt--leve", () => { if (confirm("Tirar esta oferta da mesa?")) mudarOferta(o, { situacao: "cancelada" }, "Oferta cancelada."); });
    }
    if (meu || EU.equipe || o.situacao === "fechada") bt("Comprovante", "bt--leve", () => comprovante("Oferta", o));
    if (!ac.children.length) ac.remove();
    return el;
  }
  async function mudarOferta(o, c, msg) { try { await B.salvarOferta(Object.assign({ id: o.id }, c)); avisar(msg); await carregar(); ir(TELA); } catch (e) { alert(e.message); } }

  // ---------------------------------------------------------------
  //  MESA DE NEGÓCIOS
  // ---------------------------------------------------------------
  function telaMesa() {
    const h = new Date().getHours();
    $("#ola").textContent = (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + ", " + EU.nome.split(" ")[0];
    const abertas = OFERTAS.filter((o) => o.situacao === "aberta");
    const m = window.ROTA_MERCADO || {};
    const ind = (p) => ((m.fisico || {}).indicadores || []).find((x) => x.produto === p);
    const mi = ind("Milho"), so = ind("Soja");
    $("#mesa-resumo").innerHTML =
      resumo("Ofertas na mesa", abertas.length, abertas.filter((o) => o.lado === "venda").length + " de venda · " + abertas.filter((o) => o.lado === "compra").length + " de compra") +
      resumo("Sacas na mesa", Math.round(abertas.reduce((s, o) => s + (num(o.sacas) || 0), 0)).toLocaleString("pt-BR"), "somando todas as ofertas") +
      resumo("Milho CEPEA", mi ? real(mi.valor) : "—", mi ? "Campinas · " + mi.data : "carregando") +
      resumo("Soja CEPEA", so ? real(so.valor) : "—", so ? "Paranaguá · " + so.data : "carregando") +
      (EU.equipe ? resumo("Comissão na mesa", real(abertas.reduce((t, o) => t + comissaoDe(num(o.sacas) || 0, o.preco || 0), 0)), comissaoTxt()) : "") +
      resumo("Dólar", m.dolar ? "R$ " + fmt(m.dolar.valor, 3) : "—", m.dolar ? (m.dolar.var >= 0 ? "▲ " : "▼ ") + fmt(Math.abs(m.dolar.var), 2) + "% hoje" : "");
    alertasBatidos();
    seuCorretor();
    const s24 = $("#ola"); if (s24 && !$("#mesa-24h")) s24.insertAdjacentHTML("afterend", '<p class="mesa-24h" id="mesa-24h"><i></i>Mesa aberta 24 horas · ofertas conferidas pela Rota em horário comercial</p>');

    const fb = (k, v, t) => '<button type="button" class="chip' + (filtro[k] === v ? " ativo" : "") + '" data-k="' + k + '" data-v="' + v + '">' + t + "</button>";
    const cidades = [...new Set(abertas.map((o) => o.cidade))].sort();
    $("#mesa-filtros").innerHTML =
      '<div class="grupo">' + fb("lado", "", "Tudo") + fb("lado", "venda", "Vendendo") + fb("lado", "compra", "Comprando") + "</div>" +
      '<div class="grupo">' + fb("produto", "", "Todos os grãos") + GRAOS.filter((g) => abertas.some((o) => o.produto === g)).map((g) => fb("produto", g, g)).join("") + "</div>" +
      '<div class="grupo">' + fb("modalidade", "", "Todos os mercados") + fb("modalidade", "fisico", "Físico") + fb("modalidade", "futuro", "Futuro") + fb("modalidade", "barter", "Troca por insumo") + "</div>" +
      '<div class="grupo"><select id="f-cidade" aria-label="Cidade"><option value="">Todas as cidades</option>' + opcoes(cidades, filtro.cidade) + "</select></div>";
    $$("#mesa-filtros .chip").forEach((b) => (b.onclick = () => { filtro[b.dataset.k] = b.dataset.v; telaMesa(); }));
    $("#f-cidade").onchange = (e) => { filtro.cidade = e.target.value; telaMesa(); };

    desenharMapa(abertas);
    const lista = abertas.filter((o) => (!filtro.lado || o.lado === filtro.lado) && (!filtro.produto || o.produto === filtro.produto) && (!filtro.modalidade || o.modalidade === filtro.modalidade) && (!filtro.cidade || o.cidade === filtro.cidade));
    const box = $("#mesa-lista"); box.innerHTML = "";
    if (!lista.length) box.innerHTML = '<div class="vazio">Nenhuma oferta com esse filtro agora. <button class="link" type="button" data-nova-oferta>Coloque a sua na mesa</button>.</div>';
    lista.forEach((o) => box.appendChild(cartaoOferta(o)));
    const fechadas = OFERTAS.filter((o) => o.situacao === "fechada").slice(0, 3);
    if (fechadas.length && !filtro.cidade) {
      const t = document.createElement("p"); t.className = "sub sub--fechados"; t.textContent = "Negócios fechados recentemente pela Rota"; box.appendChild(t);
      fechadas.forEach((o) => box.appendChild(cartaoOferta(o)));
    }
    telaReal();
    ligarNovaOferta();
  }

  // ---------------------------------------------------------------
  //  CONFIANÇA: rosto de quem opera, como a Rota protege o negócio
  // ---------------------------------------------------------------
  function seuCorretor() {
    let box = $("#mesa-corretor");
    if (!box) { box = document.createElement("div"); box.id = "mesa-corretor"; $("#mesa-resumo").after(box); }
    if (EU.equipe) { box.innerHTML = ""; return; }
    const e = (R.equipe || [])[0] || {};
    const zap = String(e.whatsapp || R.whatsapp || "").replace(/\D/g, "");
    box.className = "corretor";
    box.innerHTML = (e.foto ? '<img src="' + esc(e.foto) + '" alt="" width="64" height="64">' : "") +
      '<div class="corretor__txt"><p class="rotulo">Seu corretor</p><b>' + esc(e.nome || "Equipe Rota") + "</b><span>" + esc(e.cargo || "") + " · Rota Agro Corretora · " + esc(R.cidade || "") + "</span>" +
      '<ul class="corretor__garantias"><li>Toda oferta passa pela conferência da Rota antes de ir para a mesa</li><li>Cadastro de quem compra e de quem vende conferido (CPF/CNPJ e inscrição)</li><li>Contrato com número, protocolo e assinatura das partes</li><li>A Rota acompanha a carga, o peso e o pagamento até o fim</li></ul></div>' +
      (zap ? '<a class="bt bt--ouro" target="_blank" rel="noopener" href="https://wa.me/55' + zap + "?text=" + encodeURIComponent("Olá, " + String(e.nome || "").split(" ")[0] + "! Sou " + EU.nome + ", cliente da Plataforma Rota.") + '">Falar comigo no WhatsApp</a>' : "");
  }

  // Onde vender melhor: preço do comprador menos o frete até lá (estimativa ajustável)
  const DIST = (a, b) => { const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 6371 * 2 * Math.asin(Math.sqrt(h)) * 1.25; };
  const FKEY = "rota_frete_tkm";
  function ondeVender(box) {
    const M = (window.ROTA_MERCADO || {}).mesa || {};
    const todos = [].concat(M.soja || [], M.milho || [], M.trigo || []).filter((x) => x.lat);
    if (!todos.length) { box.innerHTML = ""; return; }
    const cids = (R.atuacao || []);
    const st = ondeVender.st = ondeVender.st || { cidade: (cids.find((c) => c.cidade === EU.cidade) || cids.find((c) => c.sede) || cids[0] || {}).cidade, produto: "Soja", tkm: num(localStorage.getItem(FKEY)) || 0.20 };
    const orig = cids.find((c) => c.cidade === st.cidade) || cids[0];
    const kgSaca = 60;
    const lista = todos.filter((x) => x.produto === st.produto).map((x) => {
      const km = Math.round(DIST(orig, x)); const frete = km * st.tkm * kgSaca / 1000;
      return Object.assign({}, x, { km, frete, liquido: x.valor - frete });
    }).sort((a, b) => b.liquido - a.liquido).slice(0, 8);
    box.innerHTML = '<h3>Onde vender melhor</h3><p class="sub">O preço que cada comprador paga hoje menos o frete da sua cidade até ele: é o que sobra por saca. O frete é uma estimativa; ajuste com o valor que você paga.</p>' +
      '<div class="onde__f"><label>Saindo de<select id="ov-cid">' + opcoes(cids.map((c) => c.cidade), st.cidade) + '</select></label><label>Grão<select id="ov-pro">' + opcoes(["Soja", "Milho", "Trigo"].filter((p) => todos.some((x) => x.produto === p)), st.produto) + '</select></label><label>Frete (R$ por tonelada por km)<input id="ov-tkm" inputmode="decimal" value="' + fmt(st.tkm, 2) + '"></label></div>' +
      '<table class="onde"><thead><tr><th>Comprador</th><th>Distância</th><th>Preço</th><th>Frete/sc</th><th>Sobra por saca</th></tr></thead><tbody>' +
      lista.map((x, i) => '<tr' + (i === 0 ? ' class="onde__top"' : "") + "><td><b>" + esc(x.praca.replace(/\/[A-Z]{2}$/, "")) + "</b><small>" + esc(x.comprador || "") + " · " + esc(x.entrega) + "</small></td><td>" + x.km.toLocaleString("pt-BR") + " km</td><td>" + real(x.valor) + "</td><td>− " + real(x.frete) + "</td><td><b>" + real(x.liquido) + "</b></td></tr>").join("") +
      '</tbody></table><p class="miudo">Distância em linha reta + 25% (aproximação da estrada). Preços de ' + esc((lista[0] || {}).data || "") + ", fonte Notícias Agrícolas. A Rota busca comprador mais perto que pague melhor que isso: coloque sua oferta na mesa.</p>" +
      '<div class="onde__bts"><button type="button" class="bt bt--ouro" id="ov-ofertar">Quero que a Rota venda meu grão</button><button type="button" class="bt bt--leve" id="ov-frete">Pedir cotação de frete</button></div>';
    $("#ov-cid", box).onchange = (e) => { st.cidade = e.target.value; ondeVender(box); };
    $("#ov-pro", box).onchange = (e) => { st.produto = e.target.value; ondeVender(box); };
    $("#ov-tkm", box).onchange = (e) => { const v = num(e.target.value); if (v != null) { st.tkm = v; localStorage.setItem(FKEY, String(v)); } ondeVender(box); };
    $("#ov-frete", box).onclick = () => {
      const sc = prompt("Quantas sacas para transportar?"); if (!sc) return;
      const dest = (lista[0] || {}).praca || "";
      const destino = prompt("Levar para onde?", dest) || dest;
      window.open(linkZap("Olá! Quero cotação de frete pela Plataforma Rota: " + sc + " sacas de " + st.produto + ", saindo de " + st.cidade + " para " + destino + ". Cliente: " + EU.nome + "."), "_blank");
    };
    $("#ov-ofertar", box).onclick = () => formOferta({ lado: "venda", produto: st.produto, modalidade: "fisico", entrega: "Imediata", cidade: st.cidade, frete: "FOB", _novo: true });
  }

  // ---------------------------------------------------------------
  //  MERCADO REAL: quem está comprando hoje, onde e por quanto
  //  (cooperativas, sindicatos e tradings; o robô grava em mercado.json)
  // ---------------------------------------------------------------
  const PERTO = ["MG", "GO", "DF", "BA", "SP", "MS", "MT", "PORTO", "PR", "SC", "RS", ""];
  const filtroReal = { produto: "Soja" };
  function telaReal() {
    const box = $("#mesa-real"); if (!box) return;
    const M = (window.ROTA_MERCADO || {}).mesa;
    const todos = M ? [].concat(M.soja || [], M.milho || [], M.trigo || []) : [];
    if (!todos.length) { box.innerHTML = ""; return; }
    const prods = ["Soja", "Milho", "Trigo"].filter((p) => todos.some((x) => x.produto === p));
    if (!prods.includes(filtroReal.produto)) filtroReal.produto = prods[0];
    const lista = todos.filter((x) => x.produto === filtroReal.produto)
      .sort((a, b) => PERTO.indexOf(a.uf) - PERTO.indexOf(b.uf) || b.valor - a.valor);
    const maior = Math.max(...lista.map((x) => x.valor));
    const data = (lista[0] || {}).data || "";
    box.innerHTML =
      '<div class="real__cabeca"><div><p class="rotulo">Mercado real · conectado</p><h2>Quem está comprando hoje</h2>' +
      '<p class="miudo">Preço pago ao produtor por cooperativas, sindicatos e tradings, praça por praça' + (data ? " · fechamento de " + esc(data) : "") +
      '. Fonte: Notícias Agrícolas. A Rota negocia o seu grão contra esses preços.</p></div>' +
      '<div class="grupo">' + prods.map((p) => '<button type="button" class="chip' + (p === filtroReal.produto ? " ativo" : "") + '" data-p="' + p + '">' + p + "</button>").join("") + "</div></div>" +
      '<div class="real__lista">' + lista.map((x, i) => {
        const v = x.var == null ? "" : x.var > 0 ? '<span class="sobe">▲ ' + fmt(x.var, 2) + "%</span>" : x.var < 0 ? '<span class="desce">▼ ' + fmt(Math.abs(x.var), 2) + "%</span>" : '<span class="igual">estável</span>';
        const uf = x.uf === "PORTO" ? "Porto" : x.uf;
        return '<article class="real__item' + (x.valor === maior ? " real__item--topo" : "") + '">' +
          '<div class="real__onde"><b>' + esc(x.praca.replace(/\/[A-Z]{2}$/, "")) + "</b><span>" + esc(uf) + (x.comprador ? " · " + esc(x.comprador) : "") + " · " + esc(x.entrega) + "</span></div>" +
          '<div class="real__preco"><b>' + real(x.valor) + "</b>" + v + "</div>" +
          '<button type="button" class="bt bt--leve" data-i="' + i + '">' + (EU.equipe ? "Pôr na mesa" : "Negociar com a Rota") + "</button></article>";
      }).join("") + "</div>";
    $$(".grupo .chip", box).forEach((b) => (b.onclick = () => { filtroReal.produto = b.dataset.p; telaReal(); }));
    $$(".real__item button", box).forEach((b) => (b.onclick = () => negociarReal(lista[+b.dataset.i])));
  }
  window.addEventListener("rota:mercado", () => { if (TELA === "mesa") { telaReal(); desenharMapa(OFERTAS.filter((o) => o.situacao === "aberta")); } });

  // mapa: quantas ofertas há em cada cidade; tocar filtra a mesa
  let MAPA = null, CAMADA = null;
  function desenharMapa(abertas) {
    const box = $("#mesa-mapa"); if (!box || !window.L) { if (box) box.hidden = true; return; }
    const coords = {}; (R.atuacao || []).forEach((c) => (coords[c.cidade.replace(/ \(.*\)$/, "")] = c));
    if (!MAPA) {
      const sede = (R.atuacao || []).find((c) => c.sede) || { lat: -18.47, lng: -47.2 };
      MAPA = L.map(box, { scrollWheelZoom: true, tap: false }).setView([sede.lat, sede.lng], 6);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 13, attribution: "&copy; OpenStreetMap" }).addTo(MAPA);
      CAMADA = L.layerGroup().addTo(MAPA);
      // botões do quadro do mapa (as ações são ligadas quando ele abre)
      MAPA.on("popupopen", (e) => {
        const el = e.popup.getElement(); if (!el) return;
        $$("[data-of]", el).forEach((b) => (b.onclick = () => {
          const o = OFERTAS.find((x) => String(x.id) === b.dataset.of); if (!o) return;
          MAPA.closePopup();
          if (b.dataset.acao === "preco") fecharNoPreco(o); else if (b.dataset.acao === "editar") formOferta(o); else formProposta(o);
        }));
        $$("[data-real]", el).forEach((b) => (b.onclick = () => { MAPA.closePopup(); negociarReal(REAIS[+b.dataset.real]); }));
      });
    }
    CAMADA.clearLayers();
    const pts = [];

    // 1) espigas: ofertas da mesa (quem vende e quem compra), cidade por cidade
    const porCidade = {};
    abertas.forEach((o) => { const k = String(o.cidade || "").replace(/ \(.*\)$/, ""); (porCidade[k] = porCidade[k] || []).push(o); });
    Object.keys(coords).forEach((cid) => {
      const c = coords[cid], ofs = porCidade[cid] || [];
      const ativo = filtro.cidade && filtro.cidade.replace(/ \(.*\)$/, "") === cid;
      const ic = L.divIcon({ className: "", html: '<div class="pino-of' + (ativo ? " pino-of--ativo" : "") + '"' + (ofs.length ? "" : ' style="opacity:.45"') + '><img src="img/pino-espiga.svg" alt="">' + (ofs.length ? "<b>" + ofs.length + "</b>" : "") + "</div>", iconSize: [34, 44], iconAnchor: [17, 43] });
      const m = L.marker([c.lat, c.lng], { icon: ic, zIndexOffset: 500 }).addTo(CAMADA);
      m.bindTooltip(c.cidade + (ofs.length ? " · " + ofs.length + " oferta(s)" : ""), { direction: "top", offset: [0, -40] });
      m.bindPopup(() => popupOfertas(c.cidade, ofs), { className: "popup-mesa", maxWidth: 320, minWidth: 260 });
      pts.push([c.lat, c.lng]);
    });

    // 2) pontos dourados: compradores reais do mercado (cooperativas, sindicatos, tradings)
    const M = (window.ROTA_MERCADO || {}).mesa || {};
    REAIS = [].concat(M.soja || [], M.milho || [], M.trigo || []).filter((x) => x.lat);
    const porPraca = {};
    REAIS.forEach((x, i) => { (porPraca[x.praca] = porPraca[x.praca] || []).push(i); });
    Object.keys(porPraca).forEach((pr) => {
      const idx = porPraca[pr], x0 = REAIS[idx[0]];
      const ic = L.divIcon({ className: "", html: '<div class="pino-real"><span>R$</span></div>', iconSize: [26, 26], iconAnchor: [13, 13] });
      const m = L.marker([x0.lat, x0.lng], { icon: ic }).addTo(CAMADA);
      m.bindTooltip(pr.replace(/\/[A-Z]{2}$/, "") + " · comprador real", { direction: "top", offset: [0, -12] });
      m.bindPopup(() => popupReal(pr, idx), { className: "popup-mesa", maxWidth: 320, minWidth: 260 });
      if (["MG", "GO", "DF"].includes(x0.uf)) pts.push([x0.lat, x0.lng]);
    });
    if (!MAPA._ajustado && pts.length) { MAPA.fitBounds(pts, { padding: [24, 24] }); MAPA._ajustado = true; }
    setTimeout(() => MAPA.invalidateSize(), 50);
  }
  let REAIS = [];
  function quemDe(o) {
    const meu = o.autor === EU.id;
    if (o.da_rota) return "Oferta da Rota";
    if (EU.equipe) return nomeDe(o.autor) + (perfilDe(o.autor).telefone ? " · " + perfilDe(o.autor).telefone : "");
    return meu ? "Sua oferta" : (o.lado === "venda" ? "Produtor" : "Comprador") + " de " + o.cidade + " (a Rota apresenta quando fechar)";
  }
  function popupOfertas(cidade, ofs) {
    if (!ofs.length) return '<div class="pm"><h4>' + esc(cidade) + '</h4><p class="pm__vazio">Nenhuma oferta aberta aqui agora.</p><button type="button" class="bt bt--ouro" onclick="document.querySelector(\'[data-nova-oferta]\').click()">Pôr uma oferta nesta cidade</button></div>';
    return '<div class="pm"><h4>' + esc(cidade) + " <small>" + ofs.length + " oferta(s)</small></h4>" + ofs.map((o) => {
      const meu = o.autor === EU.id, ref = o.preco ? referencia(o.produto) : null;
      const bts = EU.equipe ? '<button type="button" class="bt bt--leve" data-of="' + o.id + '" data-acao="editar">Editar</button>'
        : meu ? "" : (o.preco ? '<button type="button" class="bt bt--ouro" data-of="' + o.id + '" data-acao="preco">' + (o.lado === "venda" ? "Comprar no preço" : "Vender no preço") + "</button>" : "") +
          '<button type="button" class="bt bt--leve" data-of="' + o.id + '" data-acao="proposta">Fazer proposta</button>';
      return '<div class="pm__item pm__item--' + o.lado + '"><p class="pm__lado">' + protOf(o) + " · " + (o.lado === "venda" ? "Vendendo" : "Comprando") + " · " + esc(MOD(o)) + (o.exemplo ? " · exemplo" : "") + "</p>" +
        "<p class=\"pm__tit\"><b>" + esc(o.produto) + "</b> " + sc(o.sacas) + " <span>" + (o.preco ? real(o.preco) + "/sc" : "a combinar") + "</span></p>" +
        (ref ? '<p class="pm__ref">' + esc(ref.rot) + " " + real(ref.valor) + "</p>" : "") +
        '<p class="pm__dados">' + (o.frete === "CIF" ? "Entregue no destino (CIF)" : "Retira no local (FOB)") + (o.validade ? " · vale até " + dataBR(o.validade) : "") + "</p>" +
        '<p class="pm__quem">👤 ' + esc(quemDe(o)) + "</p>" + (o.obs ? '<p class="pm__obs">' + esc(o.obs) + "</p>" : "") +
        (bts ? '<div class="pm__bts">' + bts + "</div>" : "") + "</div>";
    }).join("") + "</div>";
  }
  function popupReal(praca, idx) {
    const itens = idx.map((i) => REAIS[i]);
    return '<div class="pm"><p class="pm__selo">● Comprador real · mercado de hoje</p><h4>' + esc(praca.replace(/\/[A-Z]{2}$/, "")) + " <small>" + esc(itens[0].uf === "PORTO" ? "Porto" : itens[0].uf) + "</small></h4>" +
      itens.map((x) => {
        const i = REAIS.indexOf(x);
        return '<div class="pm__item pm__item--compra"><p class="pm__lado">Comprando · ' + esc(x.entrega) + "</p>" +
          '<p class="pm__tit"><b>' + esc(x.produto) + "</b> <span>" + real(x.valor) + "/sc</span></p>" +
          '<p class="pm__quem">🏢 ' + esc(x.comprador || "Comprador da praça") + "</p>" +
          '<p class="pm__dados">Fechamento de ' + esc(x.data) + (x.var ? " · " + (x.var > 0 ? "▲ " : "▼ ") + fmt(Math.abs(x.var), 2) + "%" : "") + " · fonte: Notícias Agrícolas</p>" +
          '<div class="pm__bts"><button type="button" class="bt bt--ouro" data-real="' + i + '">' + (EU.equipe ? "Pôr na mesa" : "Negociar com a Rota") + "</button></div></div>";
      }).join("") + "</div>";
  }
  function negociarReal(x) {
    if (!x) return;
    const disp = /dispon/i.test(x.entrega);
    const ref = "Mercado real: " + (x.comprador || "comprador") + " paga " + real(x.valor) + " em " + x.praca + " (" + x.entrega + ", " + x.data + ").";
    const base = { produto: x.produto, preco: x.valor, modalidade: disp ? "fisico" : "futuro", entrega: disp ? "Imediata" : x.entrega, obs: ref, _novo: true };
    formOferta(EU.equipe ? Object.assign(base, { lado: "compra", cidade: x.praca, frete: "CIF" })
                         : Object.assign(base, { lado: "venda", cidade: EU.cidade || "Coromandel", frete: "FOB" }));
  }

  const resumo = (r, v, s) => '<div class="num"><span>' + r + "</span><b>" + v + "</b><small>" + s + "</small></div>";

  function ligarNovaOferta() { $$("[data-nova-oferta]").forEach((b) => (b.onclick = () => formOferta())); }

  // ---------------------------------------------------------------
  //  NOVA OFERTA / EDITAR
  // ---------------------------------------------------------------
  function formOferta(o) {
    const novo = !o || !!o._novo; o = o || { lado: EU.tipo === "comprador" ? "compra" : "venda", produto: "Milho", modalidade: "fisico", entrega: "Imediata", cidade: EU.cidade || "Coromandel", frete: "FOB" };
    const listaCid = CIDADES.includes(o.cidade) ? CIDADES : CIDADES.concat(o.cidade ? [o.cidade] : []);
    janela(novo ? (EU.equipe ? "Oferta da Rota" : "Colocar oferta na mesa") : "Editar oferta",
      '<div class="dupla">' + campo("Eu quero", '<select name="lado">' + opcoes([["venda", "Vender"], ["compra", "Comprar"]], o.lado) + "</select>") +
      campo("Grão", '<select name="produto">' + opcoes(GRAOS, o.produto) + "</select>") + "</div>" +
      '<div class="dupla">' + campo("Quantidade (sacas de 60 kg)", '<input name="sacas" inputmode="numeric" value="' + esc(o.sacas || "") + '" placeholder="Ex.: 2000">') +
      campo("Preço por saca (R$) <small>vazio = a combinar</small>", '<input name="preco" inputmode="decimal" value="' + esc(o.preco ? fmt(o.preco, 2) : "") + '" placeholder="Ex.: 62,50">') + "</div>" +
      '<p class="ref-form" id="ref-form"></p>' +
      '<div class="barter-campos" id="barter-campos"' + (o.modalidade === "barter" ? "" : " hidden") + ">" + campo("Insumo que quer receber em troca", '<input name="insumo" value="' + esc(o.insumo || "") + '" placeholder="Ex.: 40 t de adubo 08-28-16, 120 sacos de semente de soja">') +
      '<p class="miudo">Troca por insumo (barter): você paga o insumo com sacas da colheita. A Rota busca a revenda e calcula quantas sacas valem o insumo no preço do dia.</p></div>' +
      '<div class="dupla">' + campo("Mercado", '<select name="modalidade">' + opcoes([["fisico", "Físico (disponível)"], ["futuro", "Futuro (safra que vem)"], ["barter", "Troca por insumo (barter)"]], o.modalidade) + "</select>") +
      campo("Entrega", '<input name="entrega" value="' + esc(o.entrega || "") + '" placeholder="Imediata, até 30 dias, Março/2027…">') + "</div>" +
      '<div class="dupla">' + campo("Cidade", '<select name="cidade">' + opcoes(listaCid, o.cidade) + '<option value="__outra">Outra cidade…</option></select>') +
      campo("Frete", '<select name="frete">' + opcoes([["FOB", "FOB (retira no local)"], ["CIF", "CIF (entregue no destino)"]], o.frete) + "</select>") + "</div>" +
      campo("Vale até", '<input name="validade" type="date" value="' + esc(o.validade || "") + '" min="' + hoje() + '">') +
      campo("Qualidade e condições", '<textarea name="obs" rows="3" placeholder="Umidade, impurezas, armazém, forma de pagamento…">' + esc(o.obs || "") + "</textarea>") +
      (EU.equipe || novo ? "" : '<p class="miudo">Ao editar, a Rota confere de novo antes de voltar para a mesa.</p>'),
      [{ t: "Cancelar", cls: "bt--leve" }, { t: novo ? (EU.equipe ? "Publicar na mesa" : "Enviar para a Rota") : "Salvar", cls: "bt--ouro", f: async () => {
        const f = ler();
        if (f.cidade === "__outra") { f.cidade = (prompt("Qual cidade?") || "").trim(); if (!f.cidade) return false; }
        const sacas = num(f.sacas); if (!sacas || sacas <= 0) { alert("Informe a quantidade de sacas."); return false; }
        const dados = { lado: f.lado, produto: f.produto, sacas, preco: num(f.preco), modalidade: f.modalidade, entrega: f.entrega || (f.modalidade === "fisico" ? "Imediata" : ""), cidade: f.cidade, frete: f.frete, validade: f.validade || null, obs: f.modalidade === "barter" && f.insumo ? "Troca por: " + f.insumo + (f.obs ? " · " + f.obs : "") : f.obs };
        if (!novo) { dados.id = o.id; if (!EU.equipe) dados.situacao = "analise"; }
        const gravada = await B.salvarOferta(dados);
        const pr = novo && gravada ? " Protocolo " + protOf(gravada) + "." : "";
        avisar((EU.equipe ? "Oferta na mesa." : "Recebido! A Rota confere e solta na mesa.") + pr);
        await carregar(); ir(EU.equipe ? (novo ? "mesa" : TELA) : "minhas");
      } }]);
    const atual = () => { const f = ler(), r = referencia(f.produto), p = num(f.preco); $("#ref-form").innerHTML = r ? "Referência de hoje: " + esc(r.rot) + " <b>" + real(r.valor) + "</b>" + (p ? " · sua oferta fica " + real(Math.abs(p - r.valor)) + (p >= r.valor ? " acima" : " abaixo") : "") : ""; };
    $$("#janela-corpo [name=produto], #janela-corpo [name=preco]").forEach((el) => (el.oninput = atual)); atual();
    const sm = $("#janela-corpo [name=modalidade]"); if (sm) sm.onchange = () => { $("#barter-campos").hidden = sm.value !== "barter"; };
  }

  // ---------------------------------------------------------------
  //  PROPOSTAS
  // ---------------------------------------------------------------
  function resumoOferta(o) { return o ? (o.lado === "venda" ? "Venda" : "Compra") + " de " + sc(o.sacas) + " de " + o.produto + " em " + o.cidade + (o.preco ? " a " + real(o.preco) : "") : "Oferta"; }
  function fecharNoPreco(o) {
    janela(o.lado === "venda" ? "Comprar no preço da oferta" : "Vender no preço da oferta",
      '<p class="grande">' + esc(resumoOferta(o)) + "</p>" +
      campo("Quantas sacas?", '<input name="sacas" inputmode="numeric" value="' + esc(o.sacas) + '">') +
      campo("Recado para o corretor (opcional)", '<textarea name="obs" rows="2" placeholder="Quando busca, forma de pagamento…"></textarea>') +
      '<p class="miudo">Você confirma o interesse no preço anunciado. O corretor da Rota fecha com a outra parte e te chama no WhatsApp para o contrato.</p>' +
      '<label class="aceite"><input type="checkbox" name="aceite" value="1"> Li e concordo: este é um compromisso de negócio registrado com protocolo. A Rota confere as partes e o contrato só vale com a assinatura de todos.</label>',
      [{ t: "Voltar", cls: "bt--leve" }, { t: "Confirmar no preço", cls: "bt--ouro", f: async () => {
        const f = ler(); const s = num(f.sacas); if (!s || s <= 0) { alert("Informe as sacas."); return false; }
        if (!f.aceite) { alert("Marque \"Li e concordo\" para confirmar."); return false; }
        await B.enviarProposta({ oferta_id: o.id, preco: o.preco, sacas: Math.min(s, num(o.sacas)), obs: [f.obs, "Aceite digital em " + new Date().toLocaleString("pt-BR")].filter(Boolean).join(" · "), no_preco: true });
        avisar("Feito! O corretor da Rota já recebeu."); await carregar(); ir("propostas");
      } }]);
  }
  function formProposta(o) {
    janela("Fazer proposta",
      '<p class="grande">' + esc(resumoOferta(o)) + "</p>" +
      '<div class="dupla">' + campo("Seu preço por saca (R$)", '<input name="preco" inputmode="decimal" value="' + esc(o.preco ? fmt(o.preco, 2) : "") + '">') +
      campo("Sacas", '<input name="sacas" inputmode="numeric" value="' + esc(o.sacas) + '">') + "</div>" +
      campo("Condições (opcional)", '<textarea name="obs" rows="3" placeholder="Prazo de retirada, pagamento, qualidade…"></textarea>'),
      [{ t: "Voltar", cls: "bt--leve" }, { t: "Enviar proposta", cls: "bt--ouro", f: async () => {
        const f = ler(); const p = num(f.preco), s = num(f.sacas);
        if (!p || !s) { alert("Informe o preço e as sacas."); return false; }
        const gp = await B.enviarProposta({ oferta_id: o.id, preco: p, sacas: s, obs: f.obs, no_preco: false });
        avisar("Proposta enviada para a Rota." + (gp && gp.id ? " Protocolo " + protPr(gp) + "." : "")); await carregar(); ir("propostas");
      } }]);
  }

  let filtroProp = "abertas";
  // linha do tempo: o cliente vê em que pé está o negócio, sem precisar perguntar
  function linhaTempo(p) {
    if (p.situacao === "recusada") return '<ol class="tempo"><li class="ok">Proposta enviada</li><li class="nao">Não aceita</li></ol>';
    const passos = ["Proposta enviada", "Rota negociando", "Acordo fechado", "Contrato assinado", "Carga entregue", "Pagamento conferido"];
    const ate = { enviada: 0, contraproposta: 1, aceita: 2, fechada: 3 }[p.situacao] || 0;
    return '<ol class="tempo">' + passos.map((t, i) => '<li class="' + (i < ate ? "ok" : i === ate ? "agora" : "") + '">' + t + "</li>").join("") + "</ol>";
  }
  function telaPropostas() {
    $("#prop-titulo").textContent = EU.equipe ? "Propostas dos clientes" : "Minhas propostas";
    const F = { abertas: "Em andamento", aceita: "Aceitas", fechada: "Fechadas", recusada: "Recusadas", todas: "Todas" };
    $("#prop-filtros").innerHTML = '<div class="grupo">' + Object.entries(F).map(([k, v]) => '<button type="button" class="chip' + (k === filtroProp ? " ativo" : "") + '" data-f="' + k + '">' + v + "</button>").join("") + "</div>";
    $$("#prop-filtros .chip").forEach((b) => (b.onclick = () => { filtroProp = b.dataset.f; telaPropostas(); }));
    const lista = PROPOSTAS.filter((p) => filtroProp === "todas" || (filtroProp === "abertas" ? ["enviada", "contraproposta"].includes(p.situacao) : p.situacao === filtroProp))
      .sort((a, b) => String(b.atualizado_em || b.criado_em).localeCompare(String(a.atualizado_em || a.criado_em)));
    const box = $("#prop-lista"); box.innerHTML = lista.length ? "" : '<div class="vazio">Nada por aqui. As propostas aparecem quando alguém negocia uma oferta da mesa.</div>';
    lista.forEach((p) => {
      const o = ofertaDe(p.oferta_id);
      const el = document.createElement("div"); el.className = "item item--" + p.situacao;
      el.innerHTML = '<div class="item__corpo"><p class="item__prot">Protocolo ' + protPr(p) + '</p><div class="item__tit">' + esc(resumoOferta(o)) + ' <span class="tag tag--' + p.situacao + '">' + SIT_PR[p.situacao] + "</span>" + (p.no_preco ? '<span class="tag tag--rapida">no preço</span>' : "") + (p.exemplo ? '<span class="tag">exemplo</span>' : "") + "</div>" +
        '<div class="item__info">' + (EU.equipe ? "<b>" + esc(nomeDe(p.autor)) + "</b> · " : "") + "Proposta: <b>" + real(p.preco) + "</b>/sc · " + sc(p.sacas) + " · total " + real(p.preco * p.sacas) + " · " + quando(p.criado_em) + "</div>" +
        linhaTempo(p) +
        (p.obs ? '<div class="item__obs">“' + esc(p.obs) + "”</div>" : "") +
        (p.contra_preco || p.resposta ? '<div class="item__resp">Rota: ' + (p.contra_preco ? "<b>" + real(p.contra_preco) + "/sc</b> " : "") + esc(p.resposta || "") + "</div>" : "") +
        '</div><div class="item__acoes"></div>';
      const ac = $(".item__acoes", el);
      const bt = (t, cls, f) => { const b = document.createElement("button"); b.type = "button"; b.className = "bt bt--mini " + cls; b.textContent = t; b.onclick = f; ac.appendChild(b); };
      if (EU.equipe) {
        if (["enviada", "contraproposta"].includes(p.situacao)) {
          bt("Aceitar", "bt--ouro", () => mudarProp(p, { situacao: "aceita" }, "Proposta aceita. Chame as partes no WhatsApp."));
          bt("Contraproposta", "", () => contraproposta(p));
          bt("Recusar", "bt--leve", () => mudarProp(p, { situacao: "recusada" }, "Proposta recusada."));
        }
        if (p.situacao === "aceita") bt("Fechar negócio", "bt--ouro", () => fecharNegocio(p));
        bt("WhatsApp", "bt--leve", () => window.open(linkZap("Olá, " + nomeDe(p.autor).split(" ")[0] + "! Sobre sua proposta de " + real(p.preco) + "/sc na Plataforma Rota:", perfilDe(p.autor).telefone), "_blank"));
      } else if (p.situacao === "contraproposta") {
        bt("Aceitar " + real(p.contra_preco || p.preco), "bt--ouro", () => mudarProp(p, { situacao: "aceita" }, "Aceito! O corretor vai te chamar para o contrato."));
        bt("Recusar", "bt--leve", () => mudarProp(p, { situacao: "recusada" }, "Contraproposta recusada."));
      }
      if (o) bt("Comprovante", "bt--leve", () => comprovante("Proposta", o, p));
      if (!ac.children.length) ac.remove();
      box.appendChild(el);
    });
  }
  async function mudarProp(p, c, msg) { try { await B.atualizarProposta(p.id, c); avisar(msg); await carregar(); ir(TELA); } catch (e) { alert(e.message); } }
  function contraproposta(p) {
    janela("Contraproposta da Rota", '<p class="grande">' + esc(resumoOferta(ofertaDe(p.oferta_id))) + "</p><p>Proposta de " + esc(nomeDe(p.autor)) + ": <b>" + real(p.preco) + "</b>/sc</p>" +
      campo("Preço da contraproposta (R$/saca)", '<input name="contra" inputmode="decimal">') + campo("Recado para o cliente", '<textarea name="resp" rows="3" placeholder="O produtor topa se retirar até sexta…"></textarea>'),
      [{ t: "Cancelar", cls: "bt--leve" }, { t: "Enviar contraproposta", cls: "bt--ouro", f: async () => {
        const f = ler(); const c = num(f.contra); if (!c) { alert("Informe o preço."); return false; }
        await mudarProp(p, { situacao: "contraproposta", contra_preco: c, resposta: f.resp }, "Contraproposta enviada. O cliente vê na tela dele.");
      } }]);
  }
  const COM = R.comissao || { tipo: "R$/saca", valor: 0.2, confirmada: false };
  const comissaoDe = (sacas, preco) => COM.tipo === "%" ? sacas * preco * COM.valor / 100 : sacas * COM.valor;
  const comissaoTxt = () => (COM.tipo === "%" ? fmt(COM.valor, 2) + "% do valor" : real(COM.valor) + " por saca") + (COM.confirmada ? "" : " (provisória, a confirmar)");
  function fecharNegocio(p) {
    const o = ofertaDe(p.oferta_id) || {};
    const preco = p.contra_preco || p.preco;
    janela("Fechar negócio", '<p class="item__prot">Protocolo ' + protPr(p) + '</p><p class="grande">' + esc(o.produto) + " · " + sc(p.sacas) + " a " + real(preco) + "/sc</p><p>Total " + real(preco * p.sacas) + ". A oferta sai da mesa com o carimbo NEGÓCIO FECHADO e o contrato vai para o painel da equipe.</p>" +
      '<p class="comissao-fechar">Comissão da Rota: <b>' + real(comissaoDe(p.sacas, preco)) + "</b><small>" + esc(comissaoTxt()) + "</small></p>",
      [{ t: "Voltar", cls: "bt--leve" }, { t: "Fechar e levar para Contratos", cls: "bt--ouro", f: async () => {
        await B.atualizarProposta(p.id, { situacao: "fechada" });
        if (o.id) await B.salvarOferta({ id: o.id, situacao: "fechada" });
        const vend = o.lado === "venda" ? o.autor : p.autor, comp = o.lado === "venda" ? p.autor : o.autor;
        const pend = JSON.parse(localStorage.getItem("rota_importar_contratos") || "[]");
        pend.push({ origem: "Plataforma Rota", data: hoje(), produto: o.produto, sacas: String(p.sacas), preco: fmt(preco, 2), modalidade: o.modalidade === "futuro" ? "Futuro" : "Físico", frete: o.frete || "FOB",
          comissaoTipo: COM.tipo, comissaoValor: fmt(COM.valor, 2), protocolo: protPr(p),
          localEntrega: o.cidade, obs: [o.obs, p.obs, o.entrega ? "Entrega: " + o.entrega : ""].filter(Boolean).join(" · "),
          vendedor: o.da_rota && o.lado === "venda" ? null : perfilDe(vend), comprador: o.da_rota && o.lado === "compra" ? null : perfilDe(comp) });
        localStorage.setItem("rota_importar_contratos", JSON.stringify(pend));
        avisar("Negócio fechado! Abra o painel da equipe: o contrato já está lá."); await carregar(); ir(TELA);
      } }]);
  }

  // ---------------------------------------------------------------
  //  MINHAS OFERTAS
  // ---------------------------------------------------------------
  function telaMinhas() {
    const lista = OFERTAS.filter((o) => o.autor === EU.id).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
    const box = $("#minhas-lista"); box.innerHTML = lista.length ? "" : '<div class="vazio">Você ainda não colocou oferta na mesa. Toque em <b>+ Nova oferta</b>.</div>';
    lista.forEach((o) => box.appendChild(cartaoOferta(o)));
    ligarNovaOferta();
  }

  // ---------------------------------------------------------------
  //  EQUIPE: CONFERIR OFERTAS E CLIENTES
  // ---------------------------------------------------------------
  function telaAnalise() {
    const ana = OFERTAS.filter((o) => o.situacao === "analise");
    const box = $("#analise-lista"); box.innerHTML = ana.length ? "" : '<div class="vazio">Nenhuma oferta esperando. Tudo conferido.</div>';
    ana.forEach((o) => box.appendChild(cartaoOferta(o)));
    ligarNovaOferta();
  }
  let filtroCad = "pendentes";
  function telaCadastros() {
    const F = { pendentes: "Esperando liberação", aprovados: "Liberados", todos: "Todos" };
    $("#cad-filtros").innerHTML = '<div class="grupo">' + Object.entries(F).map(([k, v]) => '<button type="button" class="chip' + (k === filtroCad ? " ativo" : "") + '" data-f="' + k + '">' + v + "</button>").join("") + "</div>";
    $$("#cad-filtros .chip").forEach((b) => (b.onclick = () => { filtroCad = b.dataset.f; telaCadastros(); }));
    const lista = PERFIS.filter((p) => filtroCad === "todos" || (filtroCad === "pendentes" ? !p.aprovado && !p.equipe : p.aprovado || p.equipe));
    const box = $("#cad-lista"); box.innerHTML = lista.length ? "" : '<div class="vazio">Ninguém nesta lista.</div>';
    const TIPO = { produtor: "Produtor", comprador: "Comprador", ambos: "Produtor e comprador" };
    lista.forEach((p) => {
      const nOf = OFERTAS.filter((o) => o.autor === p.id).length, nPr = PROPOSTAS.filter((x) => x.autor === p.id).length;
      const el = document.createElement("div"); el.className = "item";
      el.innerHTML = '<div class="item__corpo"><div class="item__tit">' + esc(p.nome) + (p.equipe ? ' <span class="tag tag--aberta">equipe</span>' : p.aprovado ? ' <span class="tag tag--aceita">liberado</span>' : ' <span class="tag tag--enviada">esperando</span>') + "</div>" +
        '<div class="item__info">' + esc(TIPO[p.tipo] || "") + " · " + esc(p.cidade || "") + " · " + esc(p.telefone || "") + (p.documento ? " · doc. " + esc(p.documento) : "") + " · desde " + dataBR(p.criado_em) + " · " + nOf + " oferta(s), " + nPr + " proposta(s)</div></div><div class=\"item__acoes\"></div>";
      const ac = $(".item__acoes", el);
      const bt = (t, cls, f) => { const b = document.createElement("button"); b.type = "button"; b.className = "bt bt--mini " + cls; b.textContent = t; b.onclick = f; ac.appendChild(b); };
      if (!p.equipe) {
        if (!p.aprovado) bt("Liberar acesso", "bt--ouro", () => mudarPerfil(p, { aprovado: true }, "Acesso liberado. Avise o cliente no WhatsApp."));
        else if (p.id !== EU.id) bt("Bloquear", "bt--leve", () => { if (confirm("Bloquear " + p.nome + "? Ele deixa de ver a mesa.")) mudarPerfil(p, { aprovado: false }, "Acesso bloqueado."); });
      }
      if (p.telefone) bt("WhatsApp", "bt--leve", () => window.open(linkZap(p.aprovado ? "Olá, " + p.nome.split(" ")[0] + "! Aqui é da Rota Agro Corretora." : "Olá, " + p.nome.split(" ")[0] + "! Seu acesso à Plataforma Rota foi liberado. Entre em " + location.href.split("#")[0], p.telefone), "_blank"));
      box.appendChild(el);
    });
  }
  async function mudarPerfil(p, c, msg) { try { await B.atualizarPerfil(p.id, c); avisar(msg); await carregar(); ir(TELA); } catch (e) { alert(e.message); } }

  // ---------------------------------------------------------------
  //  MERCADO: conversor e alertas de preço
  // ---------------------------------------------------------------
  const AKEY = () => "rota_alertas_" + (EU ? EU.id : "");
  function telaMercado() {
    let extra = $("#mercado-extra");
    if (!extra) { extra = document.createElement("div"); extra.id = "mercado-extra"; extra.className = "ferramentas"; $("#t-mercado").appendChild(extra); }
    const m = window.ROTA_MERCADO || {};
    const ch = ((m.futuro || {}).chicago_agora || []);
    const al = JSON.parse(localStorage.getItem(AKEY()) || "[]");
    extra.innerHTML = '<div class="ferr ferr--largo" id="onde-vender"></div>' +
      '<div class="ferr"><h3>Chicago em reais por saca</h3><p class="sub">Quanto o preço de Chicago dá em R$ por saca de 60 kg, no dólar de agora. É a paridade bruta: sem prêmio de porto, frete e impostos.</p><table class="conv">' +
      (ch.length && m.dolar ? ch.map((x) => "<tr><td>" + esc(x.produto) + "</td><td>US$ " + fmt(x.valor, 2) + "/bu</td><td><b>" + real(x.valor * m.dolar.valor * BU_POR_SACA[x.produto]) + "</b>/sc</td></tr>").join("") : '<tr><td colspan="3">Carregando…</td></tr>') +
      "</table>" + (m.dolar ? '<p class="miudo">Dólar usado: R$ ' + fmt(m.dolar.valor, 4) + "</p>" : "") + "</div>" +
      '<div class="ferr"><h3>Alerta de preço</h3><p class="sub">Avisamos aqui na mesa quando o indicador passar do preço que você quer.</p>' +
      '<form class="alerta-f" id="alerta-f"><select name="p">' + opcoes(["Milho", "Soja"]) + '</select><select name="dir">' + opcoes([["acima", "chegar a"], ["abaixo", "cair para"]]) + '</select><input name="v" inputmode="decimal" placeholder="R$ por saca"><button class="bt bt--ouro bt--mini">Criar alerta</button></form>' +
      '<ul class="alertas">' + (al.length ? al.map((a, i) => "<li>" + esc(a.p) + " " + (a.dir === "acima" ? "chegar a" : "cair para") + " <b>" + real(a.v) + '</b> <button type="button" class="link" data-del="' + i + '">apagar</button></li>').join("") : '<li class="sub">Nenhum alerta ainda.</li>') + "</ul></div>";
    ondeVender($("#onde-vender"));
    $("#alerta-f").onsubmit = (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const v = num(f.v); if (!v) return alert("Informe o preço.");
      al.push({ p: f.p, dir: f.dir, v }); localStorage.setItem(AKEY(), JSON.stringify(al)); avisar("Alerta criado."); telaMercado();
    };
    $$("[data-del]", extra).forEach((b) => (b.onclick = () => { al.splice(+b.dataset.del, 1); localStorage.setItem(AKEY(), JSON.stringify(al)); telaMercado(); }));
  }
  function alertasBatidos() {
    const m = window.ROTA_MERCADO; let box = $("#mesa-alertas");
    if (!box) { box = document.createElement("div"); box.id = "mesa-alertas"; $("#mesa-resumo").after(box); }
    if (!m || !EU) { box.innerHTML = ""; return; }
    const al = JSON.parse(localStorage.getItem(AKEY()) || "[]");
    const batidos = al.filter((a) => { const r = ((m.fisico || {}).indicadores || []).find((x) => x.produto === a.p); return r && (a.dir === "acima" ? r.valor >= a.v : r.valor <= a.v); });
    box.innerHTML = batidos.map((a) => '<div class="alerta-batido">🔔 ' + esc(a.p) + " " + (a.dir === "acima" ? "chegou a" : "caiu para") + " " + real(a.v) + " no CEPEA. Hora de falar com o corretor? " +
      '<a href="' + linkZap("Olá! Meu alerta de " + a.p + " bateu na Plataforma Rota. Vamos negociar?") + '" target="_blank" rel="noopener">Chamar no WhatsApp</a></div>').join("");
  }
  window.addEventListener("rota:mercado", () => { if (EU && TELA === "mesa") telaMesa(); if (EU && TELA === "mercado") telaMercado(); });

  // atualiza a mesa sozinha a cada 30 s (propostas novas, ofertas liberadas)
  setInterval(async () => { if (EU && document.visibilityState === "visible" && !J.open) { await carregar(); ir(TELA); } }, 30000);

  iniciar();
})();

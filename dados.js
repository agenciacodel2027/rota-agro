// =====================================================================
//  ROTA AGRO CORRETORA — dados fixos do site (vindos do Instagram @rotaagrocorretora)
//  Cotações e lotes do dia NÃO ficam aqui: a equipe muda pelo painel (admin.html),
//  que grava o arquivo publicado.js. Campo sem dado = "PENDENTE".
// =====================================================================
window.ROTA = {
  empresa: "Rota Agro Corretora",
  slogan: "Solução em Agronegócio!",
  cidade: "Coromandel – MG",
  regiao: "Alto Paranaíba e Triângulo Mineiro",
  fundacao: "2022-11-07",            // "3 anos" celebrados em 07/11/2025

  // Comissão padrão da corretagem. PROVISÓRIA: média de mercado, confirmar com o Emanuel.
  comissao: { tipo: "R$/saca", valor: 0.20, confirmada: false },

  whatsapp: "34998889570",           // WhatsApp principal (Emanuel)
  telefoneFixo: "(34) 3841-2094",    // escritório
  email: "contato@rotaagronegocios.com.br",
  endereco: "PENDENTE",
  instagram: "rotaagrocorretora",

  equipe: [
    { nome: "Emanuel de Paula", cargo: "Diretor Comercial", whatsapp: "34998889570", foto: "img/emanuel-rosto.jpg" },
    { nome: "Silvana Duarte",   cargo: "Comercial",         whatsapp: "34988229089" },
    { nome: "José Hugo",        cargo: "Comercial",         whatsapp: "34988225555" }
  ],

  // Mapa "Onde atuamos" (confirmar a lista com a Rota). sede: true = marcador principal.
  atuacao: [
    { cidade: "Coromandel", setor: "Soja, milho e café. Sede da Rota, no coração do Alto Paranaíba.", lat: -18.4733, lng: -47.2003, sede: true },
    { cidade: "Patos de Minas", setor: "Milho, soja e feijão. Polo de armazéns e cidade da Fenamilho.", lat: -18.5789, lng: -46.5181 },
    { cidade: "Patrocínio", setor: "Café do Cerrado Mineiro, soja e milho.", lat: -18.9437, lng: -46.9934 },
    { cidade: "Guarda-Mor", setor: "Soja, milho e feijão irrigado.", lat: -17.7731, lng: -47.0997 },
    { cidade: "Vazante", setor: "Soja, milho e pecuária.", lat: -17.9869, lng: -46.9089 },
    { cidade: "Lagamar", setor: "Soja, milho e pecuária.", lat: -18.1756, lng: -46.8086 },
    { cidade: "Monte Carmelo", setor: "Café, soja e milho.", lat: -18.7247, lng: -47.4986 },
    { cidade: "Abadia dos Dourados", setor: "Soja, milho e pecuária.", lat: -18.4836, lng: -47.4031 },
    { cidade: "Paracatu", setor: "Soja, milho e feijão irrigado em pivôs.", lat: -17.2252, lng: -46.8711 },
    { cidade: "Presidente Olegário", setor: "Soja, milho e feijão.", lat: -18.4178, lng: -46.4181 },
    { cidade: "Catalão (GO)", setor: "Soja e milho, com indústria de máquinas agrícolas.", lat: -18.1660, lng: -47.9440 },
    { cidade: "Araguari", setor: "Café, soja e milho.", lat: -18.6456, lng: -48.1934 }
  ],

  // Crédito no rodapé do site
  credito: { texto: "Tecnologia", nome: "Portal Sariema", link: "" },

  // Valores iniciais. Depois que o painel publicar, valem os do publicado.js.
  cotacoesAtualizadasEm: "PENDENTE",
  cotacoes: [
    { produto: "Milho", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Coromandel" },
    { produto: "Soja", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Coromandel" },
    { produto: "Sorgo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Coromandel" },
    { produto: "Trigo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Coromandel" },
    { produto: "Milho", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patos de Minas" },
    { produto: "Soja", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patos de Minas" },
    { produto: "Sorgo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patos de Minas" },
    { produto: "Trigo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patos de Minas" },
    { produto: "Milho", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patrocínio" },
    { produto: "Soja", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patrocínio" },
    { produto: "Sorgo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patrocínio" },
    { produto: "Trigo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Patrocínio" },
    { produto: "Milho", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Guarda-Mor" },
    { produto: "Soja", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Guarda-Mor" },
    { produto: "Sorgo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Guarda-Mor" },
    { produto: "Trigo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Guarda-Mor" },
    { produto: "Milho", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Paracatu" },
    { produto: "Soja", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Paracatu" },
    { produto: "Sorgo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Paracatu" },
    { produto: "Trigo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Paracatu" },
    { produto: "Milho", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Monte Carmelo" },
    { produto: "Soja", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Monte Carmelo" },
    { produto: "Sorgo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Monte Carmelo" },
    { produto: "Trigo", unidade: "saca 60 kg", valor: "PENDENTE", praca: "Monte Carmelo" }
  ],
  lotes: []
};

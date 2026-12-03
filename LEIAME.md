# Rota Agro Corretora: site + painel

Mesmo modelo das imobiliárias (Nova Kasa e Dinâmika), no ramo de grãos. Os dados vieram do Instagram @rotaagrocorretora (03/12/2026).

## Como mostrar sem o Claude
- Dois cliques em **LIGAR SITE ROTA AGRO** (Área de Trabalho). Em uns 20 segundos abre o bloco de notas com o link do site e do painel, já copiados para colar no WhatsApp. Vale enquanto o PC estiver ligado.
- Para tirar do ar: **DESLIGAR SITE ROTA AGRO**. Porta local 8797.
- Para pôr na internet de vez: `python sites-no-ar/subir_github.py rota-agronegocios rota-agro`.

## O site (index.html)
Faixa no topo com o dólar e o euro ao vivo e as cotações do painel; abertura com o Emanuel; serviços (físico, futuro, proteção de preço, logística, classificação, inteligência de mercado); cotações da região; **Mercado agora** (Chicago, B3 e dólar ao vivo); **Alerta de Rota** (oportunidades com carimbo NEGÓCIO FECHADO); quem somos e equipe com o WhatsApp de cada um; mapa de atuação; formulário que manda a mensagem pronta no WhatsApp.

## O painel (admin.html, link "Área da equipe" no rodapé)
- **Hoje:** contratos ativos, sacas a entregar, comissão a receber e recebida; alertas (entrega atrasada, pagamento vencendo, comissão a cobrar, cliente sem conversa, cotação não atualizada).
- **Contratos:** vendedor, comprador, grão, sacas, preço, físico/futuro, FOB/CIF, prazos, comissão (R$/saca ou %), entregas com romaneio, saldo, e a impressão da confirmação de negócio.
- **Clientes:** funil (arrastar entre etapas), produtores e compradores, histórico de conversas.
- **Oportunidades** e **Cotações:** vão para o site.
- **Site e cópias:** ligar ao GitHub, baixar/restaurar cópia, senha, exemplos para demonstração (nunca vão para o site).

Clientes e contratos ficam só no aparelho em que foram lançados. Baixe a cópia toda semana.

## Falta (PENDENTE)
- Endereço do escritório; logo original em arquivo (a do site foi redesenhada em vetor a partir do perfil).
- Confirmar com a Rota: as cidades do mapa (`dados.js`, `atuacao`) e os serviços de proteção de preço, logística e classificação.

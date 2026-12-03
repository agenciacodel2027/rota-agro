# Robô de preços da Rota Agro: busca o mercado de grãos físico e futuro e grava mercado.json na raiz do site.
# Roda sozinho no GitHub (.github/workflows/mercado.yml), a cada 30 min nos dias úteis. Só usa a biblioteca padrão.
# Teste no PC:  python rota-agronegocios/robo/mercado.py
import html, json, os, re, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone, timedelta

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "mercado.json")
NA = "https://www.noticiasagricolas.com.br/cotacoes/"
UA = {"User-Agent": "Mozilla/5.0 (Rota Agro; cotacoes)"}
BRT = timezone(timedelta(hours=-3))


def baixar(url):
    for tentativa in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:
            erro = e
            time.sleep(2 + tentativa * 3)
    raise erro


def num(t):
    t = (t or "").strip().replace("%", "").replace("+", "")
    if not re.search(r"\d", t):
        return None
    return float(t.replace(".", "").replace(",", ".")) if "," in t else float(t)


def tabela(pagina):
    """Primeira tabela da página (a mais recente) e a data de fechamento."""
    t = baixar(NA + pagina)
    data = re.search(r"Fechamento:\s*([\d/]+)", t)
    tab = re.search(r"<table.*?</table>", t, re.S)
    linhas = []
    if tab:
        for tr in re.findall(r"<tr>(.*?)</tr>", tab.group(0), re.S):
            cel = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
            if cel:
                linhas.append(cel)
    return (data.group(1) if data else ""), linhas


def indicador(pagina, produto, praca, unidade):
    data, ls = tabela(pagina)
    if not ls:
        return None
    l = ls[0]
    return {"produto": produto, "praca": praca, "valor": num(l[1]), "var": num(l[2]) if len(l) > 2 else None,
            "unidade": unidade, "data": l[0] if re.match(r"\d", l[0]) else data, "fonte": "CEPEA/Esalq"}


def contratos(pagina, produto, bolsa, unidade, col_var):
    data, ls = tabela(pagina)
    out = []
    for l in ls[:5]:
        v = num(l[1])
        if v is None:
            continue
        out.append({"produto": produto, "bolsa": bolsa, "contrato": l[0], "valor": v,
                    "var": num(l[col_var]) if len(l) > col_var else None, "unidade": unidade})
    return data, out


# Praças das cooperativas mais perto do Alto Paranaíba e as de referência nacional
PRACAS = ["Rio Verde/GO", "Jataí/GO", "Machado/MG", "Campinas/SP", "Oeste da Bahia/BA", "Sorriso/MT", "Porto Paranaguá", "Porto Santos"]


def cooperativas(pagina, produto):
    data, ls = tabela(pagina)
    out = []
    for l in ls:
        nome = l[0]
        alvo = next((p for p in PRACAS if nome.startswith(p)), None)
        v = num(l[1]) if len(l) > 1 else None
        if not alvo or v is None:
            continue
        rotulo = alvo.replace("Porto ", "Porto de ")
        quando = re.search(r"\((dispon[íi]vel|[A-Z][a-z]{2}(?:/[A-Z][a-z]{2})?/\d{2,4})\)", nome, re.I)
        if quando:
            rotulo += " · " + quando.group(1).lower().replace("disponível", "disponível")
        if any(o["praca"] == rotulo for o in out):
            continue
        out.append({"produto": produto, "praca": rotulo, "valor": v,
                    "var": num(l[2]) if len(l) > 2 else None, "unidade": "R$/sc 60 kg"})
    return data, out


def chicago_ao_vivo():
    """Contrato mais próximo de Chicago, quase ao vivo (Yahoo Finance)."""
    out = []
    for sim, prod in (("ZS=F", "Soja"), ("ZC=F", "Milho"), ("ZW=F", "Trigo")):
        try:
            j = json.loads(baixar("https://query1.finance.yahoo.com/v8/finance/chart/" + sim + "?range=1d&interval=1d"))
            m = j["chart"]["result"][0]["meta"]
            out.append({"produto": prod, "valor": round(m["regularMarketPrice"] / 100, 4),
                        "var": round(m.get("regularMarketChangePercent") or 0, 2), "unidade": "US$/bushel",
                        "hora": datetime.fromtimestamp(m["regularMarketTime"], BRT).strftime("%d/%m %H:%M")})
        except Exception as e:
            print("  aviso: Chicago", prod, e)
    return out


def dolar():
    try:
        j = json.loads(baixar("https://economia.awesomeapi.com.br/json/last/USD-BRL"))["USDBRL"]
        return {"valor": float(j["bid"]), "var": float(j["pctChange"])}
    except Exception as e:
        print("  aviso: dólar", e)
        return None


def mesa_real(pagina, produto):
    """Todas as praças: quem está comprando, onde e por quanto (mercado real do dia)."""
    data, ls = tabela(pagina)
    out = []
    for l in ls:
        v = num(l[1]) if len(l) > 1 else None
        if v is None:
            continue
        nome = re.sub(r"\s+", " ", l[0]).strip()
        partes = re.findall(r"\(([^)]*)\)", nome)
        base = re.sub(r"\s*\(.*$", "", nome).strip()
        entrega = next((x for x in partes if re.match(r"(?i)dispon|[A-Z][a-z]{2}/", x)), "")
        comprador = next((x for x in reversed(partes) if x != entrega), "")
        uf = (re.search(r"/([A-Z]{2})(?![a-z])", nome) or re.search(r"(PORTO)", nome.upper()))
        out.append({"produto": produto, "praca": base, "uf": uf.group(1) if uf else "", "comprador": comprador,
                    "entrega": entrega or "disponível", "valor": v, "var": num(l[2]) if len(l) > 2 else None,
                    "unidade": "R$/sc 60 kg", "data": data, "fonte": "Notícias Agrícolas"})
    return out


# Coordenadas das praças (para o mapa da Mesa). Busca uma vez no OpenStreetMap e guarda em robo/coordenadas.json.
COORD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "coordenadas.json")
APELIDO = {"Oeste da Bahia/BA": "Barreiras, Bahia", "Porto Paranaguá": "Paranaguá, Paraná", "Porto Rio Grande": "Rio Grande, Rio Grande do Sul",
           "Porto Santos/SP": "Santos, São Paulo", "Porto Santos": "Santos, São Paulo"}


def coordenadas(itens):
    try:
        cache = json.load(open(COORD, encoding="utf-8"))
    except Exception:
        cache = {}
    mudou = False
    for x in itens:
        k = x["praca"]
        if k not in cache:
            q = APELIDO.get(k) or re.sub(r"/([A-Z]{2})$", r", \1", k) + ", Brasil"
            try:
                j = json.loads(baixar("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=" + urllib.parse.quote(q)))
                cache[k] = [round(float(j[0]["lat"]), 4), round(float(j[0]["lon"]), 4)] if j else None
            except Exception as e:
                print("  aviso: coordenada", k, e)
                continue
            mudou = True
            time.sleep(1.1)
        if cache.get(k):
            x["lat"], x["lng"] = cache[k]
    if mudou:
        json.dump(cache, open(COORD, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    return itens


def main():
    antigo = {}
    if os.path.exists(SAIDA):
        try:
            antigo = json.load(open(SAIDA, encoding="utf-8"))
        except Exception:
            pass
    M = {"atualizado": datetime.now(BRT).strftime("%Y-%m-%d %H:%M"), "fisico": {}, "futuro": {}, "mesa": {}, "fontes": [
        "CEPEA/Esalq e cooperativas, via Notícias Agrícolas", "B3 e CME Group (Chicago), via Notícias Agrícolas e Yahoo Finance", "AwesomeAPI (dólar)"]}
    tarefas = [
        ("fisico", "indicadores", lambda: [x for x in (
            indicador("soja/soja-indicador-cepea-esalq-porto-paranagua", "Soja", "Porto de Paranaguá", "R$/sc 60 kg"),
            indicador("milho/indicador-cepea-esalq-milho", "Milho", "Campinas/SP", "R$/sc 60 kg")) if x]),
        ("fisico", "soja_pracas", lambda: cooperativas("soja/soja-mercado-fisico-sindicatos-e-cooperativas", "Soja")[1]),
        ("fisico", "milho_pracas", lambda: cooperativas("milho/milho-mercado-fisico-sindicatos-e-cooperativas", "Milho")[1]),
        ("futuro", "milho_b3", lambda: contratos("milho/milho-b3-prego-regular", "Milho", "B3", "R$/sc 60 kg", 2)[1]),
        ("futuro", "soja_chicago", lambda: contratos("soja/soja-bolsa-de-chicago-cme-group", "Soja", "Chicago", "US$/bushel", 3)[1]),
        ("futuro", "milho_chicago", lambda: contratos("milho/milho-bolsa-de-chicago-cme-group", "Milho", "Chicago", "US$/bushel", 3)[1]),
        ("futuro", "trigo_chicago", lambda: contratos("trigo/trigo-bolsa-de-chicago-cme-group", "Trigo", "Chicago", "US$/bushel", 3)[1]),
        ("futuro", "chicago_agora", chicago_ao_vivo),
        ("mesa", "soja", lambda: coordenadas(mesa_real("soja/soja-mercado-fisico-sindicatos-e-cooperativas", "Soja"))),
        ("mesa", "milho", lambda: coordenadas(mesa_real("milho/milho-mercado-fisico-sindicatos-e-cooperativas", "Milho"))),
        ("mesa", "trigo", lambda: coordenadas(mesa_real("trigo/trigo-mercado-fisico", "Trigo"))),
    ]
    falhas = 0
    for grupo, chave, f in tarefas:
        try:
            v = f()
        except Exception as e:
            v = None
            print("  aviso:", chave, e)
        if not v:  # sem dado novo: mantém o último que deu certo
            v = (antigo.get(grupo) or {}).get(chave) or []
            falhas += 1
        M[grupo][chave] = v
    M["dolar"] = dolar() or antigo.get("dolar")
    if falhas == len(tarefas):
        print("ERRO: nenhuma fonte respondeu; mercado.json não foi trocado.")
        sys.exit(1)
    json.dump(M, open(SAIDA, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("mercado.json gravado:", M["atualizado"], "| fontes com falha:", falhas)


if __name__ == "__main__":
    main()

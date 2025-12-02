from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import pandas as pd
from pathlib import Path
from datetime import date, timedelta
import statsmodels.api as sm

import sympy as sp
import math
from datetime import date

from sqlalchemy.orm import Session

from database import Base, engine, SessionLocal
from models import CenarioOtimizado

CEPEA_XLS_PATH = Path(__file__).parent / "dados_cepea_boi.xls"
# ---------- CRIA TABELAS NO BANCO ----------

Base.metadata.create_all(bind=engine)


# ---------- FUNÇÃO PARA PEGAR SESSÃO DO BANCO ----------

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------- FASTAPI APP ----------

app = FastAPI(
    title="API Otimização de Semi-Confinamento de Gado",
    description=(
        "Calcula o tempo ótimo de semi-confinamento para maximizar o lucro por animal, "
        "gera curvas de análise e salva os cenários em SQLite."
    ),
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # em produção você restringe, mas pra projeto ok assim
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- Pydantic MODELS (REQUEST / RESPONSE) ----------

class OtimizacaoRequest(BaseModel):
    P0: float = Field(..., description="Peso inicial médio do animal (kg)")
    p: float = Field(..., description="Preço de venda por kg (R$/kg)")
    C0: float = Field(..., description="Custo inicial fixo por animal (R$)")
    c_racao: float = Field(..., description="Custo diário de alimentação por animal (R$/dia)")
    c_oper: float = Field(..., description="Custo operacional diário por animal (R$/dia)")
    g0: float = Field(..., description="Ganho de peso inicial (kg/dia)")
    k: float = Field(..., description="Taxa de queda do ganho de peso (1/dia, k > 0)")
    t_min: float = Field(30.0, description="Tempo mínimo em dias para considerar no confinamento")
    t_max: float = Field(150.0, description="Tempo máximo em dias para considerar no confinamento")
    produtor: Optional[str] = Field(None, description="Nome do produtor/persona (opcional)")
    descricao: Optional[str] = Field(None, description="Descrição do cenário (opcional)")


# ---------- CONFIGURAÇÃO SIMBÓLICA COM SYMPY ----------

t = sp.Symbol("t", real=True)


def construir_lucro_simbolico(P0, p, C0, c_racao, c_oper, g0, k):
    """
    L(t) = (pP0 - C0) + (p g0 - c_d) t - (p k / 2) t^2
    onde c_d = c_racao + c_oper
    """
    c_d = c_racao + c_oper
    L = (p * P0 - C0) + (p * g0 - c_d) * t - (p * k / 2) * t**2
    return sp.simplify(L)



def construir_modelo_numerico(request: OtimizacaoRequest):
    """
    Retorna funções numéricas para:
      - lucro L(t)
      - peso P(t)
    a partir dos parâmetros do request,
    além das expressões simbólicas L e P_t.
    """
    L = construir_lucro_simbolico(
        P0=request.P0,
        p=request.p,
        C0=request.C0,
        c_racao=request.c_racao,
        c_oper=request.c_oper,
        g0=request.g0,
        k=request.k,
    )

    P_t = request.P0 + request.g0 * t - (request.k / 2) * t**2

    L_func = sp.lambdify(t, L, "math")
    P_func = sp.lambdify(t, P_t, "math")

    return L_func, P_func, L, P_t


def calcular_otimo(request: OtimizacaoRequest):
    # monta modelo numérico e simbólico
    L_func, P_func, L, P_t = construir_modelo_numerico(request)

    # derivadas simbólicas
    L_prime = sp.diff(L, t)
    L_second = sp.diff(L_prime, t)

    # resolve L'(t) = 0
    sol = sp.solve(sp.Eq(L_prime, 0), t)
    t_star = float(sol[0]) if sol else None
    L_second_val = float(L_second.subs(t, t_star)) if t_star is not None else None

    t_min = request.t_min
    t_max = request.t_max

    # se não achou ponto crítico, usa borda
    if t_star is None:
        t_otimo_continuo = None
        t_otimo_inteiro = int(round(t_min))
        otimo_tipo = "borda"
        motivo = "Não foi possível encontrar um ponto crítico (L'(t) = 0)."
    else:
        # ótimo contínuo respeitando domínio
        t_otimo_continuo = min(max(t_star, t_min), t_max)

        # candidatos inteiros: arredores + bordas
        candidatos = set()
        for val in [t_otimo_continuo, math.floor(t_otimo_continuo), math.ceil(t_otimo_continuo)]:
            if t_min <= val <= t_max:
                candidatos.add(int(round(val)))

        candidatos.add(int(round(t_min)))
        candidatos.add(int(round(t_max)))

        melhor_t = None
        melhor_L = -1e18

        for ti in sorted(candidatos):
            L_val = L_func(ti)
            if L_val > melhor_L:
                melhor_L = L_val
                melhor_t = ti

        t_otimo_inteiro = melhor_t
        otimo_tipo = "maximo_inteiro"
        motivo = None

    lucro_otimo = float(L_func(t_otimo_inteiro))
    peso_final = float(P_func(t_otimo_inteiro))
    receita_final = peso_final * request.p
    c_d = request.c_racao + request.c_oper
    custo_variavel = c_d * t_otimo_inteiro
    custo_total = request.C0 + custo_variavel

    data_inicio = date.today()
    data_abate = data_inicio + timedelta(days=int(t_otimo_inteiro))

    preco_arroba_previsto = prever_preco_arroba(data_abate)
    if preco_arroba_previsto is not None:
        preco_kg_previsto = preco_arroba_previsto / 15.0  # 1 @ = 15 kg
    else:
        preco_kg_previsto = None

    return {
        "t_star_teorico": t_star,
        "t_otimo_continuo_dom": t_otimo_continuo,
        "t_otimo_inteiro": t_otimo_inteiro,
        "otimo_tipo": otimo_tipo,
        "motivo": motivo,
        "lucro_otimo": lucro_otimo,
        "peso_final_estimado": peso_final,
        "receita_final_estimada": receita_final,
        "custo_total_estimado": custo_total,
        "data_inicio_confinamento": data_inicio.isoformat(),
        "data_abate_sugerida": data_abate.isoformat(),
        "preco_arroba_previsto": preco_arroba_previsto,
        "preco_kg_previsto": preco_kg_previsto,
        "parametros": {
            "P0": request.P0,
            "p": request.p,
            "C0": request.C0,
            "c_racao": request.c_racao,
            "c_oper": request.c_oper,
            "g0": request.g0,
            "k": request.k,
            "t_min": request.t_min,
            "t_max": request.t_max,
        },
        "derivadas": {
            "L_expr": str(L),
            "L_prime_expr": str(L_prime),
            "L_second_expr": str(L_second),
            "L_second_no_t_star": L_second_val,
        },
    }

def carregar_serie_cepea():
    """
    Lê o XLS do Cepea e retorna uma série temporal (pandas Series)
    com índice de datas e valores em float (R$/@).
    """
    if not CEPEA_XLS_PATH.exists():
        return None

    # Lê o XLS (engine xlrd para .xls)
    df = pd.read_excel(CEPEA_XLS_PATH, engine="xlrd")

    # Ajuste os nomes das colunas conforme seu arquivo:
    # "Data" → coluna de datas
    # "Valor" → coluna com o preço da arroba (ex: '321,10')
    df["Data"] = pd.to_datetime(df["Data"], dayfirst=True, errors="coerce")
    df = df.dropna(subset=["Data"])
    df = df.sort_values("Data")

    # seleciona a coluna de preço
    serie = df.set_index("Data")["Valor"]

    # Converte '321,10' -> '321.10' -> float
    serie = (
        serie.astype(str)
        .str.strip()
        .str.replace(".", "", regex=False)   # remove separador de milhar
        .str.replace(",", ".", regex=False)  # vírgula -> ponto
    )
    serie = serie.astype(float)

    # garante frequência diária e preenche buracos por interpolação temporal
    serie = serie.asfreq("D")
    serie = serie.interpolate(method="time")

    return serie


def prever_preco_arroba(data_alvo: date) -> float | None:
    serie = carregar_serie_cepea()
    if serie is None or serie.empty:
        return None

    ultima_data = serie.index.max().date()

    if data_alvo <= ultima_data:
        recorte = serie.loc[:data_alvo]
        if recorte.empty:
            return float(serie.iloc[-1])
        return float(recorte.iloc[-1])

    passos = (data_alvo - ultima_data).days
    if passos <= 0:
        return float(serie.iloc[-1])

    try:
        modelo = sm.tsa.ARIMA(serie, order=(1, 1, 1))
        ajuste = modelo.fit()
        previsoes = ajuste.forecast(steps=passos)
        valor_prev = float(previsoes.iloc[-1])
        return valor_prev
    except Exception as e:
        print("Erro ao ajustar modelo ARIMA / prever preço:", e)
        return float(serie.iloc[-1])
    
# ---------- ROTAS ----------

@app.get("/")
def raiz():
    return {
        "mensagem": "API de Otimizacao de Semi-Confinamento de Gado rodando. Acesse /docs para testar."
    }


@app.post("/otimizar-confinamento")
def otimizar_confinamento(req: OtimizacaoRequest, db: Session = Depends(get_db)):
    """
    Recebe os parâmetros do sistema de semi-confinamento,
    calcula o tempo ótimo e salva o cenário no SQLite.
    """
    resultado = calcular_otimo(req)

    cenario = CenarioOtimizado(
        produtor=req.produtor,
        descricao=req.descricao,
        P0=req.P0,
        p=req.p,
        C0=req.C0,
        c_racao=req.c_racao,
        c_oper=req.c_oper,
        g0=req.g0,
        k=req.k,
        t_min=req.t_min,
        t_max=req.t_max,
        t_star_teorico=resultado.get("t_star_teorico"),
        t_otimo_continuo=resultado.get("t_otimo_continuo_dom"),
        t_otimo_inteiro=resultado.get("t_otimo_inteiro"),
        lucro_otimo=resultado.get("lucro_otimo"),
        peso_final_estimado=resultado.get("peso_final_estimado"),
        receita_final_estimada=resultado.get("receita_final_estimada"),
        custo_total_estimado=resultado.get("custo_total_estimado"),
    )

    db.add(cenario)
    db.commit()
    db.refresh(cenario)

    resultado["cenario_id"] = cenario.id
    return resultado


@app.post("/curva-lucro")
def curva_lucro(req: OtimizacaoRequest):
    """
    Retorna pontos de lucro e peso em função dos dias
    para o intervalo [t_min, t_max].
    Usado para desenhar gráficos de análise no front.
    """
    L_func, P_func, _, _ = construir_modelo_numerico(req)

    t_min = int(req.t_min)
    t_max = int(req.t_max)

    pontos = []
    for ti in range(t_min, t_max + 1):
        pontos.append({
            "t": ti,
            "lucro": float(L_func(ti)),
            "peso": float(P_func(ti)),
        })

    return {"pontos": pontos}


@app.get("/cenarios")
def listar_cenarios(
    produtor: Optional[str] = None,
    lucro_min: Optional[float] = None,
    db: Session = Depends(get_db),
):
    """
    Lista cenários de otimização já calculados e salvos no SQLite,
    com filtros opcionais:
      - produtor: filtra por nome (contém)
      - lucro_min: filtra por lucro mínimo
    """
    query = db.query(CenarioOtimizado)

    if produtor:
        query = query.filter(CenarioOtimizado.produtor.ilike(f"%{produtor}%"))

    if lucro_min is not None:
        query = query.filter(CenarioOtimizado.lucro_otimo >= lucro_min)

    cenarios = query.order_by(CenarioOtimizado.criado_em.desc()).all()

    resposta = []
    for c in cenarios:
        resposta.append({
            "id": c.id,
            "criado_em": c.criado_em,
            "produtor": c.produtor,
            "descricao": c.descricao,
            "P0": c.P0,
            "p": c.p,
            "t_otimo_inteiro": c.t_otimo_inteiro,
            "lucro_otimo": c.lucro_otimo,
            "peso_final_estimado": c.peso_final_estimado,
        })
    return resposta


@app.get("/precos")
def precos_mercado():
    """
    Retorna o último preço disponível da arroba do boi gordo no XLS do Cepea.
    """
    serie = carregar_serie_cepea()
    if serie is None or serie.empty:
        hoje = date.today().isoformat()
        return {
            "fonte": "CEPEA (simulado - XLS não encontrado ou vazio)",
            "data": hoje,
            "arroba_boi_gordo": 290.0,
        }

    ultima_data = serie.index.max().date()
    ultimo_valor = float(serie.iloc[-1])

    return {
        "fonte": "CEPEA (arquivo XLS)",
        "data": ultima_data.isoformat(),
        "arroba_boi_gordo": ultimo_valor,
    }


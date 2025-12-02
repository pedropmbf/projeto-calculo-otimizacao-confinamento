# Confinamento Optimizer 🐂  
_Otimização do tempo de semi-confinamento de gado de corte_

Aplicação **full stack** (FastAPI + React) que ajuda o produtor a decidir **quantos dias manter o gado em semi-confinamento** para **maximizar o lucro**, usando um **modelo matemático com derivadas** e **dados reais de mercado (Cepea)**.   

---

## 📌 Sumário

- [Contexto e objetivo](#-contexto-e-objetivo)
- [Modelagem matemática (resumo)](#-modelagem-matemática-resumo)
- [Arquitetura do sistema](#-arquitetura-do-sistema)
- [Tecnologias utilizadas](#-tecnologias-utilizadas)
- [Estrutura de pastas sugerida](#-estrutura-de-pastas-sugerida)
- [Como rodar o backend (FastAPI)](#-como-rodar-o-backend-fastapi)
- [Como rodar o frontend (React)](#-como-rodar-o-frontend-react)
- [Endpoints da API](#-endpoints-da-api)
- [Banco de dados e persistência](#-banco-de-dados-e-persistência)
- [Uso típico / fluxo do usuário](#-uso-típico--fluxo-do-usuário)
- [Limitações e trabalhos futuros](#-limitações-e-trabalhos-futuros)
- [Licença](#-licença)

---

## 🎯 Contexto e objetivo

Este projeto foi desenvolvido como parte de um trabalho de Cálculo, cujo objetivo é:

- Identificar e **modelar matematicamente um problema real** com função objetivo e domínio bem definidos;  
- Aplicar **derivadas de 1ª e 2ª ordem** para localizar e classificar pontos de máximo/mínimo;  
- Validar a solução com **dados reais**;  
- Entregar um **sistema full stack** que recebe dados de um cliente (persona) e recomenda a melhor decisão;  
- Comunicar com clareza o contexto, hipóteses e interpretação dos resultados. :contentReference[oaicite:1]{index=1}  

No caso deste repositório, o problema escolhido foi:

> Determinar o **tempo ótimo de semi-confinamento** de bovinos de corte que **maximiza o lucro por animal**.

---

## 🧮 Modelagem matemática (resumo)

Seja \( t \) o número de dias em semi-confinamento.

### Variáveis principais

- \( P_0 \): peso inicial do animal (kg)  
- \( p \): preço de venda por kg (R$/kg)  
- \( C_0 \): custo inicial fixo por animal (R$)  
- \( c_{\text{ração}} \): custo diário de alimentação (R$/dia)  
- \( c_{\text{oper}} \): custo operacional diário (R$/dia)  
- \( g_0 \): ganho de peso inicial (kg/dia)  
- \( k \): taxa de queda do ganho de peso (1/dia)  
- \( t_{\min}, t_{\max} \): intervalo de dias considerado  

### Função de peso

O peso do animal ao longo do tempo é modelado como:  

\[
P(t) = P_0 + g_0 t - \frac{k}{2} t^2
\]

Essa expressão é usada tanto para cálculo do lucro quanto para exibir o peso final estimado no frontend. :contentReference[oaicite:2]{index=2}  

### Função lucro

Definindo o custo diário total:

\[
c_d = c_{\text{ração}} + c_{\text{oper}},
\]

a função lucro é:

\[
L(t) = (pP_0 - C_0) + (pg_0 - c_d)t - \frac{pk}{2} t^2
\]

Essa é uma **função quadrática côncava** (quando \( p,k > 0 \)), permitindo usar derivadas para encontrar o máximo. :contentReference[oaicite:3]{index=3}  

O backend utiliza **SymPy** para:

- Construir simbolicamente \( L(t) \)  
- Calcular \( L'(t) \) e \( L''(t) \)  
- Resolver \( L'(t) = 0 \) para obter \( t^\* \) teórico  
- Verificar bordas \( [t_{\min}, t_{\max}] \) e arredondar para \( t \) inteiro ótimo. :contentReference[oaicite:4]{index=4}  

Além disso, a API retorna:

- Tempo ótimo contínuo e inteiro  
- Lucro ótimo  
- Peso final estimado  
- Receita e custo total estimados  
- Datas de início e abate sugerido  
- Projeção de preço da arroba usando série histórica Cepea + ARIMA. :contentReference[oaicite:5]{index=5}  

---

## 🏗 Arquitetura do sistema

### Backend (FastAPI)

Arquivos principais:

- `database.py` – cria o engine SQLite, sessão e Base do SQLAlchemy. :contentReference[oaicite:6]{index=6}  
- `models.py` – define a tabela `cenarios_otimizados` com todos os parâmetros de entrada e resultados calculados. :contentReference[oaicite:7]{index=7}  
- `main.py` – contém:
  - definição dos modelos Pydantic de request/response,
  - funções de modelagem matemática,
  - rotas da API (`/`, `/otimizar-confinamento`, `/curva-lucro`, `/cenarios`, `/precos`),
  - integração com Cepea (XLS) e ARIMA. :contentReference[oaicite:8]{index=8}  

### Frontend (React)

- `App.jsx` – componente principal que:
  - exibe o formulário de parâmetros do cenário,
  - chama a API para otimização,
  - exibe os resultados e detalhes matemáticos,
  - desenha gráficos de lucro e peso ao longo dos dias,
  - lista cenários recentes salvos no banco. :contentReference[oaicite:9]{index=9}  

---

## 🛠 Tecnologias utilizadas

**Backend**

- Python
- [FastAPI](https://fastapi.tiangolo.com/) – API REST
- [SQLAlchemy](https://www.sqlalchemy.org/) – ORM e conexão SQLite   
- [SymPy](https://www.sympy.org/) – derivadas e manipulação simbólica :contentReference[oaicite:11]{index=11}  
- [Pandas](https://pandas.pydata.org/) – leitura e tratamento da série de preços do Cepea :contentReference[oaicite:12]{index=12}  
- [statsmodels](https://www.statsmodels.org/) – modelo ARIMA para projeção do preço da arroba :contentReference[oaicite:13]{index=13}  
- SQLite – persistência de cenários otimizados (`confinamento.db`)   

**Frontend**

- React (SPA) :contentReference[oaicite:15]{index=15}  
- Tailwind CSS (estilização utilitária) :contentReference[oaicite:16]{index=16}  
- [Recharts](https://recharts.org/) – gráficos de lucro/peso e lucro por cenário :contentReference[oaicite:17]{index=17}  

---

## 📂 Estrutura de pastas sugerida

Uma estrutura possível para organizar o repositório:

```bash
projeto-confinamento/
├── backend/
│   ├── main.py
│   ├── models.py
│   ├── database.py
│   ├── dados_cepea_boi.xls
│   └── requirements.txt  # opcional, recomendado
├── frontend/
│   └── src/
│       └── App.jsx
├── README.md
└── confinamento.db       # criado automaticamente pelo backend

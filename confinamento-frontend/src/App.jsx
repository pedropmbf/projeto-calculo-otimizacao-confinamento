import { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";

const API_URL = "http://127.0.0.1:8000";

function App() {
  const [form, setForm] = useState({
    produtor: "João da Fazenda Teste",
    descricao: "Lote de novilhos Nelore",
    P0: 350,
    p: 15, // será sobrescrito pelo Cepea quando carregar
    C0: 3000,
    c_racao: 12,
    c_oper: 5,
    g0: 1.5,
    k: 0.01,
    t_min: 30,
    t_max: 150,
  });

  const [resultado, setResultado] = useState(null);
  const [cenarios, setCenarios] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingCenarios, setLoadingCenarios] = useState(false);
  const [erro, setErro] = useState("");
  const [curva, setCurva] = useState(null);

  const [precosCepea, setPrecosCepea] = useState(null);
  const [loadingPrecos, setLoadingPrecos] = useState(false);
  const [erroPrecos, setErroPrecos] = useState("");

  // helpers para data e moeda
  const formatDate = (iso) => {
    if (!iso) return "-";
    try {
      return new Date(iso).toLocaleDateString("pt-BR");
    } catch {
      return iso;
    }
  };

  const formatCurrency = (v) => {
    if (v === null || v === undefined || Number.isNaN(v)) return "-";
    return v.toFixed(2);
  };

  // Carrega preços do Cepea ao abrir a página
  useEffect(() => {
    const carregarPrecos = async () => {
      setLoadingPrecos(true);
      setErroPrecos("");

      try {
        const resp = await fetch(`${API_URL}/precos`);
        if (!resp.ok) {
          throw new Error("Erro ao buscar preços do Cepea");
        }
        const data = await resp.json();
        setPrecosCepea(data);

        if (data.arroba_boi_gordo) {
          // converte R$/@ para R$/kg (1 arroba = 15 kg)
          const precoKg = data.arroba_boi_gordo / 15.0;
          setForm((prev) => ({
            ...prev,
            p: Number(precoKg.toFixed(2)),
          }));
        }
      } catch (error) {
        console.error(error);
        setErroPrecos("Não foi possível carregar preços do Cepea.");
      } finally {
        setLoadingPrecos(false);
      }
    };

    carregarPrecos();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]:
        name === "produtor" || name === "descricao"
          ? value
          : value === ""
          ? ""
          : Number(value),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErro("");
    setLoading(true);
    setResultado(null);
    setCurva(null);

    try {
      // 1) Chama /otimizar-confinamento
      const response = await fetch(`${API_URL}/otimizar-confinamento`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        throw new Error(`Erro na API: ${response.status}`);
      }

      const data = await response.json();
      setResultado(data);

      // 2) Chama /curva-lucro para obter pontos de lucro/peso x dias
      try {
        const curvaResp = await fetch(`${API_URL}/curva-lucro`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(form),
        });

        if (curvaResp.ok) {
          const curvaData = await curvaResp.json();
          setCurva(curvaData.pontos);
        } else {
          setCurva(null);
        }
      } catch (err) {
        console.error("Erro ao carregar curva:", err);
        setCurva(null);
      }
    } catch (err) {
      console.error(err);
      setErro(
        "Erro ao comunicar com a API. Verifique se o backend está rodando em 127.0.0.1:8000."
      );
    } finally {
      setLoading(false);
    }
  };

  const carregarCenarios = async () => {
    setLoadingCenarios(true);
    setErro("");

    try {
      const resp = await fetch(`${API_URL}/cenarios`);
      if (!resp.ok) {
        throw new Error("Erro ao buscar cenários");
      }
      const data = await resp.json();
      setCenarios(data);
    } catch (err) {
      console.error(err);
      setErro("Não foi possível carregar os cenários salvos.");
    } finally {
      setLoadingCenarios(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-sky-900 text-slate-50 flex items-center justify-center px-4 py-6">
      <div className="w-full max-w-6xl">
        {/* topo */}
        <header className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-sky-500/20 border border-sky-400/50">
                🐂
              </span>
              <span>Confinamento Optimizer</span>
            </h1>
            <p className="mt-1 text-sm md:text-base text-slate-300 max-w-xl">
              Simulador de tempo ótimo de semi-confinamento de gado de corte,
              com base em modelo matemático de lucro, custos e projeção de preço.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs md:text-sm text-slate-300 items-center">
            <span className="px-3 py-1 rounded-full bg-slate-800/70 border border-slate-700">
              Backend: FastAPI + SymPy + SQLite + ARIMA
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-800/70 border border-slate-700">
              Frontend: React + Tailwind + Recharts
            </span>

            {loadingPrecos && (
              <span className="px-3 py-1 rounded-full bg-slate-800/70 border border-slate-700 text-[11px]">
                Carregando preços Cepea...
              </span>
            )}

            {precosCepea && !loadingPrecos && (
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[11px]">
                Cepea: {precosCepea.arroba_boi_gordo.toFixed(2)} R$/@{" "}
                <span className="text-slate-300">
                  ({precosCepea.data || "data não informada"})
                </span>
              </span>
            )}

            {erroPrecos && (
              <span className="px-3 py-1 rounded-full bg-red-900/40 border border-red-700/60 text-red-200 text-[11px]">
                {erroPrecos}
              </span>
            )}
          </div>
        </header>

        {/* painel principal */}
        <div className="grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          {/* formulário */}
          <section className="bg-slate-900/80 border border-slate-700/70 rounded-2xl shadow-2xl shadow-black/40 backdrop-blur p-5 md:p-6">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Configuração do cenário
            </h2>

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Produtor / Persona
                  </label>
                  <input
                    type="text"
                    name="produtor"
                    value={form.produtor}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-50 placeholder-slate-500 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                    placeholder="Ex: João da Fazenda Santa Luzia"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Descrição do lote
                  </label>
                  <input
                    type="text"
                    name="descricao"
                    value={form.descricao}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-50 placeholder-slate-500 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                    placeholder="Ex: 100 novilhos Nelore, 18@ iniciais"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Peso inicial (P0) [kg]
                  </label>
                  <input
                    type="number"
                    name="P0"
                    value={form.P0}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Preço venda (p) [R$/kg]{" "}
                    <span className="text-[10px] text-slate-400">
                      (auto do Cepea, mas você pode editar)
                    </span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    name="p"
                    value={form.p}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Custo inicial (C0) [R$]
                  </label>
                  <input
                    type="number"
                    name="C0"
                    value={form.C0}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Custo ração/dia [R$]
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    name="c_racao"
                    value={form.c_racao}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Custo operacional/dia [R$]
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    name="c_oper"
                    value={form.c_oper}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Ganho inicial (g0) [kg/dia]
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    name="g0"
                    value={form.g0}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Taxa de queda do ganho (k)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    name="k"
                    value={form.k}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      t mín [dias]
                    </label>
                    <input
                      type="number"
                      name="t_min"
                      value={form.t_min}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      t máx [dias]
                    </label>
                    <input
                      type="number"
                      name="t_max"
                      value={form.t_max}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/60 outline-none"
                    />
                  </div>
                </div>
              </div>

              {erro && (
                <div className="text-xs text-red-300 bg-red-900/40 border border-red-700/60 rounded-xl px-3 py-2">
                  {erro}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/30 hover:bg-sky-400 transition disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? "Calculando..." : "Calcular tempo ótimo"}
              </button>
            </form>
          </section>

          {/* resultado + cenários */}
          <section className="space-y-4">
            {/* card de resultado */}
            <div className="bg-slate-900/80 border border-slate-700/70 rounded-2xl shadow-2xl shadow-black/40 backdrop-blur p-5 md:p-6">
              <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-sm">
                  f(x)
                </span>
                Resultado da otimização
              </h2>

              {!resultado && (
                <p className="text-sm text-slate-300">
                  Preencha os parâmetros ao lado e clique em{" "}
                  <span className="font-semibold text-sky-300">
                    &quot;Calcular tempo ótimo&quot;
                  </span>{" "}
                  para ver o melhor tempo de semi-confinamento.
                </p>
              )}

              {resultado && (
                <div className="space-y-4 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/40 text-[11px] uppercase tracking-wide font-semibold">
                      Cenário #{resultado.cenario_id}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/40 text-[11px] uppercase tracking-wide font-semibold">
                      Ótimo: {resultado.t_otimo_inteiro} dias
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                      <p className="text-[11px] text-slate-400">
                        Tempo ótimo contínuo
                      </p>
                      <p className="text-base font-semibold">
                        {resultado.t_otimo_continuo_dom?.toFixed(2)} dias
                      </p>
                    </div>
                    <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                      <p className="text-[11px] text-slate-400">
                        Tempo ótimo inteiro
                      </p>
                      <p className="text-base font-semibold">
                        {resultado.t_otimo_inteiro} dias
                      </p>
                    </div>
                    <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                      <p className="text-[11px] text-slate-400">
                        Peso final estimado
                      </p>
                      <p className="text-base font-semibold">
                        {resultado.peso_final_estimado.toFixed(2)} kg
                      </p>
                    </div>
                    <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                      <p className="text-[11px] text-slate-400">
                        Lucro ótimo estimado
                      </p>
                      <p className="text-base font-semibold text-emerald-300">
                        R$ {resultado.lucro_otimo.toFixed(2)}
                      </p>
                    </div>
                    <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                      <p className="text-[11px] text-slate-400">
                        Receita estimada
                      </p>
                      <p className="text-base font-semibold">
                        R$ {resultado.receita_final_estimada.toFixed(2)}
                      </p>
                    </div>
                    <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                      <p className="text-[11px] text-slate-400">
                        Custo total estimado
                      </p>
                      <p className="text-base font-semibold">
                        R$ {resultado.custo_total_estimado.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* BLOCO NOVO: Projeção de mercado (Cepea + ARIMA) */}
                  <div className="mt-2">
                    <h3 className="text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                      Projeção de mercado (Cepea + modelo)
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                        <p className="text-[11px] text-slate-400">
                          Início do confinamento
                        </p>
                        <p className="text-base font-semibold">
                          {formatDate(resultado.data_inicio_confinamento)}
                        </p>
                      </div>
                      <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                        <p className="text-[11px] text-slate-400">
                          Data de abate sugerida
                        </p>
                        <p className="text-base font-semibold">
                          {formatDate(resultado.data_abate_sugerida)}
                        </p>
                      </div>
                      <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                        <p className="text-[11px] text-slate-400">
                          Preço projetado da arroba
                        </p>
                        <p className="text-base font-semibold">
                          {resultado.preco_arroba_previsto != null
                            ? `R$ ${formatCurrency(
                                resultado.preco_arroba_previsto
                              )}`
                            : "Não disponível"}
                        </p>
                      </div>
                      <div className="bg-slate-900/80 rounded-xl border border-slate-700/70 px-3 py-2">
                        <p className="text-[11px] text-slate-400">
                          Preço projetado por kg
                        </p>
                        <p className="text-base font-semibold">
                          {resultado.preco_kg_previsto != null
                            ? `R$ ${formatCurrency(
                                resultado.preco_kg_previsto
                              )}`
                            : "Não disponível"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* gráfico lucro x dias / peso x dias */}
                  {curva && (
                    <div className="mt-2">
                      <p className="text-xs text-slate-400 mb-1">
                        Curvas de lucro e peso em função dos dias.
                      </p>
                      <div className="h-48 bg-slate-950/60 rounded-xl border border-slate-700/80 px-2 py-2">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={curva}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                            <XAxis
                              dataKey="t"
                              tick={{ fontSize: 10, fill: "#9ca3af" }}
                              label={{
                                value: "Dias em semi-confinamento",
                                position: "insideBottom",
                                offset: -2,
                                fill: "#9ca3af",
                                fontSize: 10,
                              }}
                            />
                            <YAxis
                              yAxisId="left"
                              tick={{ fontSize: 10, fill: "#9ca3af" }}
                            />
                            <YAxis
                              yAxisId="right"
                              orientation="right"
                              tick={{ fontSize: 10, fill: "#9ca3af" }}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "#020617",
                                borderColor: "#1e293b",
                                fontSize: 11,
                              }}
                              labelStyle={{ color: "#e5e7eb" }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Line
                              yAxisId="left"
                              type="monotone"
                              dataKey="lucro"
                              name="Lucro (R$)"
                              stroke="#22c55e"
                              dot={false}
                              strokeWidth={2}
                            />
                            <Line
                              yAxisId="right"
                              type="monotone"
                              dataKey="peso"
                              name="Peso (kg)"
                              stroke="#38bdf8"
                              dot={false}
                              strokeWidth={2}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  <details className="mt-1">
                    <summary className="text-xs text-slate-400 cursor-pointer">
                      Ver detalhes matemáticos (L(t), L&apos;(t), L&quot;(t))
                    </summary>
                    <div className="mt-2 text-[11px] font-mono bg-slate-950/80 border border-slate-700 rounded-lg p-2 max-h-40 overflow-auto">
                      <p>L(t) = {resultado.derivadas.L_expr}</p>
                      <p>L&apos;(t) = {resultado.derivadas.L_prime_expr}</p>
                      <p>L&quot;(t) = {resultado.derivadas.L_second_expr}</p>
                    </div>
                  </details>
                </div>
              )}
            </div>

            {/* card de cenários */}
            <div className="bg-slate-900/80 border border-slate-700/70 rounded-2xl shadow-2xl shadow-black/40 backdrop-blur p-5 md:p-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-100">
                  Cenários recentes (SQLite)
                </h2>
                <button
                  type="button"
                  onClick={carregarCenarios}
                  disabled={loadingCenarios}
                  className="text-[11px] inline-flex items-center rounded-full border border-sky-400 px-3 py-1.5 font-medium text-sky-200 hover:bg-sky-500/10 disabled:opacity-60"
                >
                  {loadingCenarios ? "Atualizando..." : "Atualizar lista"}
                </button>
              </div>

              {/* gráfico de lucro por cenário */}
              {cenarios.length > 0 && (
                <div className="mb-3 h-36 bg-slate-950/60 rounded-xl border border-slate-700/80 px-2 py-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={cenarios.map((c, idx) => ({
                        idx: idx + 1,
                        lucro: c.lucro_otimo,
                        t: c.t_otimo_inteiro,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                      <XAxis
                        dataKey="idx"
                        tick={{ fontSize: 10, fill: "#9ca3af" }}
                        label={{
                          value: "Cenário",
                          position: "insideBottom",
                          offset: -2,
                          fill: "#9ca3af",
                          fontSize: 10,
                        }}
                      />
                      <YAxis tick={{ fontSize: 10, fill: "#9ca3af" }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#020617",
                          borderColor: "#1e293b",
                          fontSize: 11,
                        }}
                        labelStyle={{ color: "#e5e7eb" }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line
                        type="monotone"
                        dataKey="lucro"
                        name="Lucro ótimo (R$)"
                        stroke="#fbbf24"
                        strokeWidth={2}
                        dot={{ r: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {cenarios.length === 0 && (
                <p className="text-xs text-slate-400">
                  Ainda não há cenários carregados. Rode algumas simulações e clique
                  em &quot;Atualizar lista&quot;.
                </p>
              )}

              {cenarios.length > 0 && (
                <ul className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {cenarios.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-xl border border-slate-700 bg-slate-950/40 px-3 py-2 text-xs"
                    >
                      <p className="font-semibold text-slate-100">
                        #{c.id} • {c.produtor || "Produtor não informado"}
                      </p>
                      <p className="text-slate-400">
                        t* = {c.t_otimo_inteiro} dias | Peso ≈{" "}
                        {c.peso_final_estimado.toFixed(1)} kg | Lucro ≈ R$
                        {c.lucro_otimo.toFixed(2)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default App;

from sqlalchemy import Column, Integer, Float, String, DateTime
from sqlalchemy.sql import func

from database import Base


class CenarioOtimizado(Base):
    __tablename__ = "cenarios_otimizados"

    id = Column(Integer, primary_key=True, index=True)

    produtor = Column(String, index=True, nullable=True)  # opcional
    descricao = Column(String, nullable=True)

    # parâmetros de entrada
    P0 = Column(Float, nullable=False)
    p = Column(Float, nullable=False)
    C0 = Column(Float, nullable=False)
    c_racao = Column(Float, nullable=False)
    c_oper = Column(Float, nullable=False)
    g0 = Column(Float, nullable=False)
    k = Column(Float, nullable=False)
    t_min = Column(Float, nullable=False)
    t_max = Column(Float, nullable=False)

    # resultados
    t_star_teorico = Column(Float, nullable=True)
    t_otimo_continuo = Column(Float, nullable=True)
    t_otimo_inteiro = Column(Float, nullable=False)
    lucro_otimo = Column(Float, nullable=False)
    peso_final_estimado = Column(Float, nullable=False)
    receita_final_estimada = Column(Float, nullable=False)
    custo_total_estimado = Column(Float, nullable=False)

    criado_em = Column(DateTime(timezone=True), server_default=func.now())

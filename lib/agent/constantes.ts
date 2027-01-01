/**
 * lib/agent/constantes.ts — CONSTANTES FÍSICAS com valor, unidade e origem, para a agente não citar número de cabeça.
 * Valores do CODATA 2018 (NIST). As sete constantes que DEFINEM o SI desde 2019 são exatas; as medidas trazem o valor
 * recomendado de 2018, e quem precisar da incerteza ou da edição mais nova deve ir à fonte (physics.nist.gov/cuu).
 * As astronômicas são as convenções da IAU (unidade astronômica de 2012; ano-luz e parsec derivados dela e de c).
 */
export type Constante = { id: string; nome: string; simbolo: string; valor: number; unidade: string; exata: boolean; origem: "CODATA 2018" | "SI (definição)" | "IAU" | "convenção"; apelidos: string[] };

const C = (id: string, nome: string, simbolo: string, valor: number, unidade: string, exata: boolean, origem: Constante["origem"], apelidos: string[]): Constante => ({ id, nome, simbolo, valor, unidade, exata, origem, apelidos });
export const CONSTANTES: readonly Constante[] = [
  C("c", "velocidade da luz no vácuo", "c", 299792458, "m/s", true, "SI (definição)", ["speed of light", "luz"]),
  C("h", "constante de Planck", "h", 6.62607015e-34, "J·s", true, "SI (definição)", ["planck"]),
  C("hbar", "constante de Planck reduzida", "ħ", 1.054571817e-34, "J·s", true, "SI (definição)", ["h barra", "h cortado", "reduced planck", "dirac"]),
  C("e", "carga elementar", "e", 1.602176634e-19, "C", true, "SI (definição)", ["elementary charge", "carga do eletron", "carga do proton"]),
  C("k", "constante de Boltzmann", "k", 1.380649e-23, "J/K", true, "SI (definição)", ["boltzmann", "kb"]),
  C("na", "constante de Avogadro", "N_A", 6.02214076e23, "1/mol", true, "SI (definição)", ["avogadro", "numero de avogadro"]),
  C("r", "constante dos gases ideais", "R", 8.314462618, "J/(mol·K)", true, "SI (definição)", ["gas constant", "gases", "constante universal dos gases"]),
  C("f", "constante de Faraday", "F", 96485.33212, "C/mol", true, "SI (definição)", ["faraday"]),
  C("sigma", "constante de Stefan-Boltzmann", "σ", 5.670374419e-8, "W/(m²·K⁴)", true, "SI (definição)", ["stefan", "stefan boltzmann"]),
  C("wien", "constante de deslocamento de Wien", "b", 2.897771955e-3, "m·K", true, "SI (definição)", ["wien"]),
  C("g_grav", "constante gravitacional", "G", 6.6743e-11, "m³/(kg·s²)", false, "CODATA 2018", ["gravitacao universal", "newton", "gravitational constant", "big g"]),
  C("eps0", "permissividade elétrica do vácuo", "ε₀", 8.8541878128e-12, "F/m", false, "CODATA 2018", ["permissividade", "epsilon zero", "vacuum permittivity"]),
  C("mu0", "permeabilidade magnética do vácuo", "μ₀", 1.25663706212e-6, "N/A²", false, "CODATA 2018", ["permeabilidade", "mu zero", "vacuum permeability"]),
  C("alpha", "constante de estrutura fina", "α", 7.2973525693e-3, "(sem unidade)", false, "CODATA 2018", ["estrutura fina", "fine structure"]),
  C("me", "massa do elétron", "m_e", 9.1093837015e-31, "kg", false, "CODATA 2018", ["eletron", "electron mass"]),
  C("mp", "massa do próton", "m_p", 1.67262192369e-27, "kg", false, "CODATA 2018", ["proton", "proton mass"]),
  C("mn", "massa do nêutron", "m_n", 1.67492749804e-27, "kg", false, "CODATA 2018", ["neutron", "neutron mass"]),
  C("u", "unidade de massa atômica", "u", 1.6605390666e-27, "kg", false, "CODATA 2018", ["dalton", "uma", "atomic mass unit"]),
  C("rydberg", "constante de Rydberg", "R∞", 10973731.56816, "1/m", false, "CODATA 2018", ["rydberg"]),
  C("a0", "raio de Bohr", "a₀", 5.29177210903e-11, "m", false, "CODATA 2018", ["bohr", "bohr radius"]),
  C("ev", "elétron-volt", "eV", 1.602176634e-19, "J", true, "SI (definição)", ["eletron volt", "eletronvolt", "electronvolt"]),
  C("g0", "aceleração padrão da gravidade", "g₀", 9.80665, "m/s²", true, "convenção", ["gravidade", "gravidade padrao", "standard gravity", "g da terra"]),
  C("atm", "atmosfera padrão", "atm", 101325, "Pa", true, "convenção", ["atmosfera", "pressao atmosferica", "standard atmosphere"]),
  C("ua", "unidade astronômica", "au", 149597870700, "m", true, "IAU", ["unidade astronomica", "astronomical unit", "distancia terra sol"]),
  C("al", "ano-luz", "ly", 9.4607304725808e15, "m", true, "IAU", ["ano luz", "light year"]),
  C("pc", "parsec", "pc", 3.0856775814913673e16, "m", true, "IAU", ["parsec"]),
];

const sem = (s: string) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_ ]+/g, " ").replace(/\s+/g, " ").trim();
/** acha pelo símbolo/identificador exato ou pelo nome; devolve as de melhor nota (até 5) */
export function acharConstantes(pedido: string): Constante[] {
  const bruto = String(pedido ?? "").trim(), q = sem(bruto);
  if (!q) return [];
  // símbolo é sensível a caixa (G não é g₀, R não é Rydberg por acaso)
  const porSimbolo = CONSTANTES.filter((c) => c.simbolo === bruto || c.id === bruto);
  if (porSimbolo.length) return porSimbolo;
  const nota = (c: Constante): number => {
    const nomes = [sem(c.nome), ...c.apelidos.map(sem)];
    if (nomes.includes(q)) return 3;
    if (nomes.some((n) => n.split(" ").includes(q) || n.includes(q))) return 2;
    const palavras = q.split(" ").filter((p) => p.length > 2 && !["constante", "massa", "valor", "qual", "the", "constant", "mass"].includes(p));
    return palavras.length && palavras.every((p) => nomes.some((n) => n.includes(p))) ? 1 : 0;
  };
  // só as de MELHOR nota: "massa do elétron" não deve trazer junto a carga do elétron
  const notas = CONSTANTES.map((c) => [c, nota(c)] as const), melhor = Math.max(0, ...notas.map(([, n]) => n));
  return melhor ? notas.filter(([, n]) => n === melhor).slice(0, 5).map(([c]) => c) : [];
}
/** o valor em notação científica de leitura humana: 6,62607015 × 10⁻³⁴ */
export function valorEmTexto(v: number): string {
  if (v !== 0 && (Math.abs(v) >= 1e6 || Math.abs(v) < 1e-3)) {
    const [m, e] = v.toExponential().split("e"), sobre = String(Number(e)).replace(/[-0-9]/g, (d) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(d)]);
    return `${m.replace(".", ",")} × 10${sobre}`;
  }
  return String(v).replace(".", ",");
}
export function constanteEmFrase(c: Constante): string {
  return `${c.nome[0].toUpperCase()}${c.nome.slice(1)} (${c.simbolo}) = ${valorEmTexto(c.valor)} ${c.unidade}. ${c.exata ? "Valor exato" : "Valor recomendado, medido (tem incerteza; veja a fonte)"}. Origem: ${c.origem}.`;
}

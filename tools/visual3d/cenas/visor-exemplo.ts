// Uma descrição de teste, com todas as formas, só para conferir o visor sem navegador (raea render visor.tsx … --in film=yes).
// Na página o visor recebe a descrição por mensagem; esta nunca aparece para ninguém.
export const EXEMPLO = {
  titulo: "Flor em vaso",
  resumo: "Teste do visor.",
  vistas: [
    { id: "fora", nome: "Por fora" },
    { id: "dentro", nome: "Por dentro" },
  ],
  partes: [
    { id: "vaso", nome: "Vaso", texto: "Segura a terra.", vista: "fora", formas: [{ tipo: "torno", pontos: [[0.5, 0], [0.62, 0.1], [0.8, 0.9], [0.86, 1], [0.78, 1]], em: [0, -1.6, 0], gira: [0, 0, 0], tam: [], cor: "#b5623c", brilho: 0.1, espelha: false }] },
    { id: "caule", nome: "Caule", texto: "Leva água e sais para cima.", vista: "fora", formas: [{ tipo: "tubo", pontos: [[0, -0.6, 0], [0.08, 0.2, 0], [-0.05, 1, 0], [0, 1.7, 0]], em: [0, 0, 0], gira: [0, 0, 0], tam: [0.07], cor: "#3f8f3a", brilho: 0, espelha: false }] },
    { id: "folha", nome: "Folhas", texto: "Fazem a fotossíntese.", vista: "fora", formas: [{ tipo: "placa", pontos: [[0, 0], [0.35, 0.18], [0.75, 0.1], [0.95, 0], [0.75, -0.1], [0.35, -0.18]], em: [0.05, 0.3, 0.08], gira: [70, -40, 25], tam: [0.03], cor: "#4caf50", brilho: 0, espelha: true }] },
    { id: "petalas", nome: "Pétalas", texto: "Atraem os polinizadores.", vista: "fora", formas: [0, 60, 120, 180, 240, 300].map((a) => ({ tipo: "esfera", em: [Math.cos((a * Math.PI) / 180) * 0.42, 1.78, Math.sin((a * Math.PI) / 180) * 0.42], gira: [0, -a, 0], tam: [0.34, 0.06, 0.2], pontos: [], cor: "#e85d9a", brilho: 0, espelha: false })) },
    { id: "miolo", nome: "Miolo", texto: "Onde ficam o pólen e o óvulo.", vista: "fora", formas: [{ tipo: "esfera", em: [0, 1.82, 0], gira: [0, 0, 0], tam: [0.18, 0.12, 0.18], pontos: [], cor: "#f2c230", brilho: 0.2, espelha: false }] },
    { id: "terra", nome: "Terra", texto: "Guarda água e nutrientes.", vista: "dentro", formas: [{ tipo: "cilindro", em: [0, -1.05, 0], gira: [0, 0, 0], tam: [0.74, 0.6, 0.8], pontos: [], cor: "#5a3d2b", brilho: 0, espelha: false }] },
    { id: "raiz", nome: "Raízes", texto: "Absorvem água e fixam a planta.", vista: "dentro", formas: [
      { tipo: "tubo", pontos: [[0, -0.6, 0], [0.15, -0.9, 0.1], [0.3, -1.3, 0.2]], em: [0, 0, 0], gira: [0, 0, 0], tam: [0.035], cor: "#e8d8b0", brilho: 0, espelha: true },
      { tipo: "capsula", em: [-0.2, -1.1, 0], gira: [0, 0, 25], tam: [0.03, 0.5], pontos: [], cor: "#e8d8b0", brilho: 0, espelha: false },
      { tipo: "anel", em: [0, -0.62, 0], gira: [90, 0, 0], tam: [0.1, 0.02], pontos: [], cor: "#c9b98a", brilho: 0, espelha: false },
      { tipo: "caixa", em: [0.3, -1.35, -0.25], gira: [0, 30, 0], tam: [0.12, 0.08, 0.1], pontos: [], cor: "#8a8f96", brilho: 0.3, espelha: false },
    ] },
  ],
};

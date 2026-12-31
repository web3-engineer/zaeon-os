/**
 * lib/montagem/catalogo — o que se sabe de cada peça do catálogo fechado: o nome em português, os pinos (do pacote, em
 * catalogo.gerado.json) e, para as que confundem, o que cada pino é. PURO: o servidor valida e escreve o pedido à IA sem
 * carregar o pacote dos desenhos.
 */
import gerado from "./catalogo.gerado.json";
import { TAGS, type TipoDePeca } from "./pecas";

type Ficha = { largura: number; altura: number; pinos: { nome: string; x: number; y: number }[] };
const FICHAS = gerado.pecas as Record<string, Ficha>;

export const NOMES: Record<TipoDePeca, string> = {
  "arduino-uno": "Arduino Uno", "arduino-nano": "Arduino Nano", "arduino-mega": "Arduino Mega", esp32: "ESP32",
  led: "LED", "led-rgb": "LED RGB", resistor: "Resistor", botao: "Botão", chave: "Chave deslizante", potenciometro: "Potenciômetro", buzzer: "Buzzer",
  servo: "Servo motor", rele: "Relé", "motor-de-passo": "Motor de passo", dht22: "Sensor DHT22", ultrassom: "Sensor ultrassônico HC-SR04",
  ldr: "Sensor de luz (LDR)", pir: "Sensor de presença (PIR)", ntc: "Sensor de temperatura (NTC)", acelerometro: "Acelerômetro MPU6050",
  "sensor-de-gas": "Sensor de gás", joystick: "Joystick", "receptor-ir": "Receptor infravermelho", lcd: "Display LCD 16×2", oled: "Display OLED",
  "7-segmentos": "Display de 7 segmentos", "anel-de-leds": "Anel de LEDs", teclado: "Teclado de membrana", relogio: "Relógio DS1307", "cartao-sd": "Leitor de cartão SD",
};
/** as placas: toda montagem tem uma (é de onde vem a energia e o programa) */
export const PLACAS: ReadonlySet<TipoDePeca> = new Set<TipoDePeca>(["arduino-uno", "arduino-nano", "arduino-mega", "esp32"]);
/** o que a IA erra sem dica */
const DICAS: Partial<Record<TipoDePeca, string>> = {
  led: "A = anodo (+, perna longa), C = catodo (−); sempre com um resistor em série",
  "led-rgb": "COM = o pino comum; R, G e B com um resistor cada",
  resistor: "1 e 2 = as duas pontas (tanto faz o lado)",
  botao: "1.l e 1.r são o mesmo contato; 2.l e 2.r, o outro",
  buzzer: "1 = negativo, 2 = positivo",
  "arduino-uno": "os digitais são 0 a 13; os analógicos, A0 a A5; GND.1, GND.2 e GND.3 são o mesmo terra",
  esp32: "os pinos são D2, D4, D5…; 3V3 é a saída de 3,3 V; GND.1 e GND.2 são o mesmo terra",
  dht22: "SDA = o pino de dados", oled: "DATA = SDA, CLK = SCL", lcd: "VSS = terra, VDD = 5 V, A e K = a luz de fundo",
};

export const ehTipo = (t: unknown): t is TipoDePeca => typeof t === "string" && Object.prototype.hasOwnProperty.call(TAGS, t) && !!FICHAS[t];
export const pinosDe = (t: TipoDePeca): string[] => FICHAS[t]!.pinos.map((p) => p.nome);
/** o palpite de tamanho para a primeira arrumação (o navegador mede de verdade depois) */
export const tamanhoDe = (t: TipoDePeca): { largura: number; altura: number } => ({ largura: FICHAS[t]!.largura, altura: FICHAS[t]!.altura });
export const lugarDoPino = (t: TipoDePeca, pino: string): { x: number; y: number } | undefined => FICHAS[t]!.pinos.find((p) => p.nome === pino);

/**
 * O pino como a IA escreveu → como o catálogo escreve. Aceita maiúscula trocada, "GND" por "GND.1" (são o mesmo
 * contato), "D13" por "13" no Arduino e "13" por "D13" no ESP32. Sem achar, undefined (a ligação é recusada, com a lista).
 */
export function acharPino(t: TipoDePeca, escrito: string): string | undefined {
  const pinos = pinosDe(t), e = escrito.trim().toUpperCase();
  const igual = (x: string) => pinos.find((p) => p.toUpperCase() === x) ?? pinos.find((p) => p.toUpperCase().startsWith(`${x}.`));
  return igual(e) ?? (/^D\d+$/.test(e) ? igual(e.slice(1)) : /^\d+$/.test(e) ? igual(`D${e}`) : undefined)
    ?? ({ "5V": igual("VCC") ?? igual("VIN"), VCC: igual("5V") ?? igual("VDD") ?? igual("V+") ?? igual("VIN"), "3.3V": igual("3V3"), "3V3": igual("3.3V"), GND: igual("VSS") } as Record<string, string | undefined>)[e];
}

/** as cores de fio que a IA pode pedir (o nome dela → a tinta) e as que damos sozinhos */
export const FIOS: Record<string, string> = { vermelho: "#e5484d", preto: "#3a3f47", amarelo: "#f2c744", verde: "#3fb950", azul: "#4c9aff", laranja: "#f08c3a", branco: "#e6e9ee", roxo: "#a37cf0" };
export const CORES_DE_LED: Record<string, string> = { vermelho: "red", verde: "green", azul: "blue", amarelo: "yellow", branco: "white", laranja: "orange" };

/** o catálogo como vai no pedido à IA: o tipo, o que é e os pinos */
export function catalogoParaOPedido(): string {
  return (Object.keys(TAGS) as TipoDePeca[]).filter(ehTipo).map((t) => {
    const pinos = pinosDe(t);
    return `- ${t} (${NOMES[t]}): ${pinos.length > 34 ? `${pinos.slice(0, 34).join(" ")} … (e os demais digitais, na ordem)` : pinos.join(" ")}${DICAS[t] ? ` — ${DICAS[t]}` : ""}`;
  }).join("\n");
}

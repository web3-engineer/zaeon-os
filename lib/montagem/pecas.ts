/**
 * lib/montagem/pecas — o CATÁLOGO FECHADO da montagem de eletrônica: as peças que a lição pode pôr na bancada. O
 * desenho de cada uma vem do pacote @wokwi/elements (MIT), travado numa versão; a IA só escolhe daqui e diz o que liga em
 * quê. Peça fora da lista não entra (a lição usa outro visual). Os pinos e o tamanho ficam em catalogo.gerado.json
 * (scripts/montagem-catalogo.ts).
 */

/** o nosso nome da peça → a tag do desenho */
export const TAGS = {
  "arduino-uno": "wokwi-arduino-uno", "arduino-nano": "wokwi-arduino-nano", "arduino-mega": "wokwi-arduino-mega", esp32: "wokwi-esp32-devkit-v1",
  led: "wokwi-led", "led-rgb": "wokwi-rgb-led", resistor: "wokwi-resistor", botao: "wokwi-pushbutton", chave: "wokwi-slide-switch",
  potenciometro: "wokwi-potentiometer", buzzer: "wokwi-buzzer", servo: "wokwi-servo", rele: "wokwi-ks2e-m-dc5", "motor-de-passo": "wokwi-stepper-motor",
  dht22: "wokwi-dht22", ultrassom: "wokwi-hc-sr04", ldr: "wokwi-photoresistor-sensor", pir: "wokwi-pir-motion-sensor", ntc: "wokwi-ntc-temperature-sensor",
  acelerometro: "wokwi-mpu6050", "sensor-de-gas": "wokwi-gas-sensor", joystick: "wokwi-analog-joystick", "receptor-ir": "wokwi-ir-receiver",
  lcd: "wokwi-lcd1602", oled: "wokwi-ssd1306", "7-segmentos": "wokwi-7segment", "anel-de-leds": "wokwi-led-ring", teclado: "wokwi-membrane-keypad",
  relogio: "wokwi-ds1307", "cartao-sd": "wokwi-microsd-card",
} as const;
export type TipoDePeca = keyof typeof TAGS;

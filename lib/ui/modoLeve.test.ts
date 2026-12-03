import { describe, it, expect, vi, afterEach } from "vitest";
import * as dispositivo from "@/lib/cyber/dispositivo";
import {
  detectarModoLeve,
  lerGpuUmaVez,
  lerPreferenciaModoLeve,
  _resetarCacheGpuModoLeve,
} from "./modoLeve";

afterEach(() => {
  vi.restoreAllMocks();
  _resetarCacheGpuModoLeve();
});

describe("lib/ui/modoLeve — matriz de detecção no automático", () => {
  it("não liga para placa integrada, pouca RAM, poucos núcleos ou 3G/4G", () => {
    expect(detectarModoLeve({ preferencia: "auto", gpu: "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)" })).toBe(false);
    expect(detectarModoLeve({ preferencia: "auto", gpu: "Intel(R) Iris(R) Xe Graphics" })).toBe(false);
    expect(detectarModoLeve({ preferencia: "auto", gpu: "AMD Radeon(TM) Graphics" })).toBe(false);
    expect(detectarModoLeve({ preferencia: "auto", gpu: "Mali-G78" })).toBe(false);
    expect(detectarModoLeve({ preferencia: "auto", memoriaGB: 2, nucleos: 2, effectiveType: "3g" })).toBe(false);
    expect(detectarModoLeve({ preferencia: "auto", memoriaGB: 4, nucleos: 4, effectiveType: "4g", gpu: "NVIDIA GeForce RTX 4060" })).toBe(false);
  });

  it("liga no automático apenas com sinais fortes: GPU software, saveData, slow-2g/2g ou reduced-motion", () => {
    expect(detectarModoLeve({ preferencia: "auto", gpu: "Google SwiftShader" })).toBe(true);
    expect(detectarModoLeve({ preferencia: "auto", gpu: "llvmpipe (LLVM 15.0.7)" })).toBe(true);
    expect(detectarModoLeve({ preferencia: "auto", gpu: "software (sem WebGL)" })).toBe(true);
    expect(detectarModoLeve({ preferencia: "auto", saveData: true })).toBe(true);
    expect(detectarModoLeve({ preferencia: "auto", effectiveType: "slow-2g" })).toBe(true);
    expect(detectarModoLeve({ preferencia: "auto", effectiveType: "2g" })).toBe(true);
    expect(detectarModoLeve({ preferencia: "auto", reducedMotion: true })).toBe(true);
  });

  it("escolhas explícitas 'leve' e 'cheio' sempre vencem os sinais automáticos", () => {
    // "leve" vence mesmo em PC forte
    expect(detectarModoLeve({
      preferencia: "leve",
      gpu: "NVIDIA GeForce RTX 4090",
      memoriaGB: 32,
      nucleos: 16,
      effectiveType: "4g",
      saveData: false,
      reducedMotion: false,
    })).toBe(true);

    // "cheio" vence mesmo com todos os sinais fortes ligados
    expect(detectarModoLeve({
      preferencia: "cheio",
      gpu: "Google SwiftShader",
      saveData: true,
      effectiveType: "2g",
      reducedMotion: true,
    })).toBe(false);
  });

  it("normaliza valores desconhecidos de preferência para 'auto'", () => {
    expect(lerPreferenciaModoLeve(null)).toBe("auto");
    expect(lerPreferenciaModoLeve(undefined)).toBe("auto");
    expect(lerPreferenciaModoLeve("invalido")).toBe("auto");
    expect(lerPreferenciaModoLeve("leve")).toBe("leve");
    expect(lerPreferenciaModoLeve("cheio")).toBe("cheio");
  });

  it("lê a GPU no máximo uma vez por aba", () => {
    const spy = vi.spyOn(dispositivo, "lerGpu").mockReturnValue("Google SwiftShader");
    expect(lerGpuUmaVez()).toBe("Google SwiftShader");
    expect(lerGpuUmaVez()).toBe("Google SwiftShader");
    expect(lerGpuUmaVez()).toBe("Google SwiftShader");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

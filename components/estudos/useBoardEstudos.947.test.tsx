// @vitest-environment jsdom
/** #947: o código do convite sai do endereço só DEPOIS que o board do link abriu (revisão do PR: se a entrada falhar,
 *  um F5 ainda tem o código para tentar de novo) */
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBoardEstudos } from "./useBoardEstudos";
vi.mock("pusher-js", () => ({ default: class { subscribe() { return { bind() {}, members: { each() {} } }; } disconnect() {} } }));

const ID = "abcdefabcdefabcdefabcdef";
const meu = { id: "meu-1", titulo: "Meus estudos", cards: [], rev: 0, papel: "dono", donoId: "eu" };
const doLink = { ...meu, id: ID, papel: "leitor", donoId: "ana" };
afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); });

function servidor(abre: boolean) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/entrar")) return { ok: abre, json: async () => ({}) };
    if (url === "/api/estudos/board") return { ok: true, json: async () => ({ board: meu, compartilhados: [] }) };
    if (url === `/api/estudos/board/${ID}`) return abre ? { ok: true, json: async () => ({ board: doLink }) } : { ok: false, status: 403, json: async () => ({}) };
    return { ok: true, json: async () => ({}) };
  }));
}

describe("#947: o convite sai do endereço depois de abrir", () => {
  it("abriu: o board do link na tela e o endereço sem convite= (o board= fica)", async () => {
    window.history.replaceState(null, "", `/research-lab?tab=sala-de-estudos&board=${ID}&convite=tok`);
    servidor(true);
    const { result } = renderHook(() => useBoardEstudos({ boardId: ID, convite: "tok", euId: "eu" }));
    await waitFor(() => expect(result.current.board?.id).toBe(ID));
    expect(window.location.search).toBe(`?tab=sala-de-estudos&board=${ID}`);
  });

  it("não abriu: o erro aparece e o código continua no endereço (F5 tenta de novo)", async () => {
    window.history.replaceState(null, "", `/research-lab?board=${ID}&convite=tok`);
    servidor(false);
    const { result } = renderHook(() => useBoardEstudos({ boardId: ID, convite: "tok", euId: "eu" }));
    await waitFor(() => expect(result.current.erro).toBeTruthy());
    expect(window.location.search).toContain("convite=tok");
  });
});

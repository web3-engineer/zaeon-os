import { describe, expect, it } from "vitest";
import { POLITICA_PADRAO, limparRegistro, resumoDaLimpeza } from "./limparRegistro";

// Chaves de mentira, montadas aqui para não existir nenhuma inteira no repositório.
const SK = "sk-" + "a1B2".repeat(8), GH = "gh" + "p_" + "Z9".repeat(15), JWT = ["eyJ" + "hbGciOiJI", "eyJ" + "zdWIiOiIx", "sig" + "NATURE99"].join("."), AWS = "AKIA" + "ABCDEFGH12345678";
describe("limpeza de registro", () => {
  it("tira chaves e tokens em vários formatos, e o mesmo valor recebe o mesmo número", () => {
    const l = limparRegistro(`chamada com ${SK}\nAuthorization: Bearer ${"tok".repeat(8)}\nrepete ${SK} e ${GH}\njwt=${JWT} aws ${AWS}\nOPENAI_API_KEY="valor-secreto-123"\nsenha: curta`);
    expect(l.texto).toBe('chamada com [chave 1]\nAuthorization: Bearer [chave 2]\nrepete [chave 1] e [chave 3]\njwt=[chave 4] aws [chave 5]\nOPENAI_API_KEY="[chave 6]"\nsenha: curta');
    expect(l.contagem.chave).toBe(7); expect(l.texto).not.toContain(SK);
    const pem = limparRegistro("antes\n-----BEGIN RSA PRIVATE KEY-----\nMIIabc\ndef\n-----END RSA PRIVATE KEY-----\ndepois"); expect(pem.texto).toBe("antes\n[chave 1]\ndepois");
  });
  it("tira credencial em endereço, e-mail, CPF, telefone, IP e nome de usuário em caminho", () => {
    const l = limparRegistro("db postgres://admin:s3nh4@10.0.0.7:5432/x\nde Ana.Lima@exemplo.com.br para ana.lima@exemplo.com.br\ncpf 123.456.789-09 tel (85) 99999-1234 ou +55 85 99999-1234\nlocal 127.0.0.1 versão 1.2.3.4000\n/Users/fulano/proj/a.ts C:\\Users\\Beltrano\\x /home/runner/w /Users/fulano/b");
    expect(l.texto).toBe("db postgres://[credencial 1]@[IP 1]:5432/x\nde [e-mail 1] para [e-mail 1]\ncpf [CPF 1] tel [telefone 1] ou [telefone 2]\nlocal 127.0.0.1 versão 1.2.3.4000\n/Users/[usuário 1]/proj/a.ts C:\\Users\\[usuário 2]\\x /home/runner/w /Users/[usuário 1]/b");
    expect(l.contagem).toMatchObject({ credencial: 1, email: 2, cpf: 1, telefone: 2, ip: 1, usuario: 3, conteudo: 0 }); expect(resumoDaLimpeza(l)).toBe("Troquei 10 trechos (usuário e senha em endereço: 1; e-mails: 2; telefones: 2; cpf: 1; endereços ip: 1; nome de usuário em caminho de pasta: 3).");
  });
  it("a política decide: categoria desligada fica; conteúdo das mensagens só sai se pedido", () => {
    const txt = '{"role":"user","content":"meu e-mail é a@b.co e a \\"senha\\" é x","model":"m","prompt":"oi"}';
    expect(POLITICA_PADRAO.conteudo).toBe(false); expect(limparRegistro(txt).texto).toBe('{"role":"user","content":"meu e-mail é [e-mail 1] e a \\"senha\\" é x","model":"m","prompt":"oi"}');
    const sem = limparRegistro(txt, { conteudo: true }); expect(sem.texto).toBe('{"role":"user","content":"[conteúdo removido: 37 caracteres]","model":"m","prompt":"[conteúdo removido: 2 caracteres]"}'); expect(sem.contagem).toMatchObject({ conteudo: 2, email: 0 });
    expect(limparRegistro("a@b.co 10.1.1.1", { email: false }).texto).toBe("a@b.co [IP 1]"); expect(limparRegistro(`x ${SK}`, { chave: false }).texto).toBe(`x ${SK}`);
  });
  it("texto limpo volta igual, e entrada enorme é cortada e avisada", () => {
    const l = limparRegistro("rodada 3 terminou em 12,5 s com nota 0.87"); expect(l).toMatchObject({ texto: "rodada 3 terminou em 12,5 s com nota 0.87", total: 0, cortado: false }); expect(resumoDaLimpeza(l)).toBe("Não achei nada do que a política manda tirar.");
    expect(limparRegistro("x".repeat(1_000_050)).cortado).toBe(true); expect(limparRegistro("").texto).toBe("");
  });
});

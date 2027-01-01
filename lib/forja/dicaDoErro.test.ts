import { describe, expect, it } from "vitest";
import { dicaDoErro } from "./dicaDoErro";

const COD = "def soma(a, b):\n    total = a + c\n    return total\n";
describe("dica em degraus a partir do erro", () => {
  it("Python: nome que não existe, com a linha do código e o nome citado", () => {
    const d = dicaDoErro('Traceback (most recent call last):\n  File "<exec>", line 2, in soma\nNameError: name \'c\' is not defined', COD)!;
    expect(d).toMatchObject({ tipo: "nome", nome: "Nome que não existe", linha: 2, alvo: "c" });
    expect(d.degraus).toEqual(["Olhe a linha 2 do seu código.", "O código usa “c”, mas nada com esse nome foi criado antes desse ponto.", "Confira três coisas: a grafia de “c” (maiúsculas contam), se ele foi criado antes de ser usado, e se o teste espera uma função ou variável com exatamente esse nome."]);
  });
  it("teste que não passou aponta para a lógica, não para uma linha; erro em linha do teste (fora do código) não vira linha", () => {
    const d = dicaDoErro('  File "<exec>", line 7, in <module>\nAssertionError', COD)!;
    expect(d).toMatchObject({ tipo: "afirmacao", linha: null }); expect(d.degraus[0]).toBe("O erro apareceu na conferência do teste: o seu código rodou, mas o resultado não bateu."); expect(d.degraus[2]).toContain("faça essa conta à mão");
    expect(dicaDoErro('  File "<exec>", line 9\nTypeError: unsupported operand', COD)).toMatchObject({ tipo: "tipo", linha: null });
  });
  it("reconhece os tipos comuns de Python e de JavaScript", () => {
    const tipo = (s: string) => dicaDoErro(s)?.tipo;
    expect(["IndentationError: expected an indented block", "SyntaxError: '(' was never closed", "TypeError: 'NoneType' object is not subscriptable", "IndexError: list index out of range", "KeyError: 'idade'", "AttributeError: 'list' object has no attribute 'push'", "ZeroDivisionError: division by zero", "ValueError: invalid literal for int()", "RecursionError: maximum recursion depth exceeded", "ModuleNotFoundError: No module named 'numpy'", "Execution timed out."].map(tipo)).toEqual(["recuo", "sintaxe", "nada", "indice", "chave", "atributo", "zero", "valor", "recursao", "modulo", "tempo"]);
    expect(["ReferenceError: total is not defined (line 3)", "TypeError: Cannot read properties of undefined (reading 'length')", "TypeError: lista.somar is not a function", "SyntaxError: Unexpected token '}'", "RangeError: Maximum call stack size exceeded", "TypeError: Assignment to constant variable."].map(tipo)).toEqual(["nome", "nada", "nao_funcao", "sintaxe", "recursao", "tipo"]);
    expect(dicaDoErro("ReferenceError: total is not defined (line 3)")).toMatchObject({ linha: 3, alvo: "total" }); expect(dicaDoErro("TypeError: Cannot read properties of undefined (reading 'length')")!.degraus[1]).toContain("“length” dela");
    expect(dicaDoErro("AttributeError: 'list' object has no attribute 'push'")).toMatchObject({ alvo: "push" }); expect(dicaDoErro("KeyError: 'idade'")!.degraus[1]).toBe("O dicionário não tem a chave “idade”.");
  });
  it("saída sem erro não vira dica; erro desconhecido manda ler a última linha; nunca passa de três degraus", () => {
    expect(dicaDoErro("")).toBeNull(); expect(dicaDoErro("3\n4\ntudo certo")).toBeNull();
    const d = dicaDoErro("CustomError: algo estranho na linha", COD)!; expect(d.tipo).toBe("outro"); expect(d.degraus).toHaveLength(3); expect(d.degraus[2]).toContain("pergunte no chat da lição");
  });
});

import { describe, expect, it } from "vitest";
import { TOTAL_DE_REGRAS, resumoDaRevisao, revisaoEmTexto, revisarSeguranca } from "./revisaoDeSeguranca";

const regras = (c: string) => revisarSeguranca(c).map((a) => `${a.linha}:${a.regra}`);
const ASPAS = '"';
describe("revisão de segurança de um trecho de código", () => {
  it("JavaScript: código de texto, HTML cru, SQL colado, comando, caminho, SSRF, certificado, hash, sorteio, CORS e registro", () => {
    const js = ["const r = eval(req.body.conta);", "el.innerHTML = '<b>' + nome + '</b>';", "db.query(`SELECT * FROM users WHERE id = ${id}`);", "exec(`convert ${arquivo} saida.png`);", "res.sendFile(req.query.arquivo);", "const x = await fetch(req.query.url);", "const agente = new https.Agent({ rejectUnauthorized: false });", "const h = crypto.createHash('md5').update(senha).digest('hex');", "const token = Math.random().toString(36);", "res.setHeader('Access-Control-Allow-Origin', '*');", "console.log('entrou', password);", "const api = 'http://api.exemplo.com/v1';"].join("\n");
    expect(regras(js)).toEqual(["1:eval", "2:html", "3:sql", "4:shell", "5:caminho", "6:ssrf", "7:tls", "8:hash", "9:sorteio", "10:cors", "11:registro", "12:http"]);
  });
  it("Python e PHP: os.system, shell=True, pickle, yaml.load, f-string em SQL, verify=False, debug, JWT sem assinatura", () => {
    const py = ["os.system('ping ' + host)", "subprocess.run(cmd, shell=True)", "dados = pickle.loads(corpo)", "cfg = yaml.load(texto)", "cur.execute(f\"SELECT * FROM t WHERE nome = '{nome}'\")", "r = requests.get(url, verify=False)", "app.run(debug=True)", "claims = jwt.decode(tok, options={'verify_signature': False})", "h = hashlib.sha1(b).hexdigest()", "$r = mysqli_query($c, \"SELECT * FROM t WHERE id = \" . $_GET['id']);", "echo file_get_contents($_GET['f']);"].join("\n");
    expect(regras(py)).toEqual(["1:shell", "2:shell", "3:desserializar", "4:desserializar", "5:sql", "6:tls", "10:sql", "11:caminho", "7:depuracao", "8:jwt", "9:hash"]);
  });
  it("senha no código: acusa o valor fixo e deixa passar variável de ambiente, exemplo e campo de formulário", () => {
    const fixo = "const senha = " + ASPAS + "Tr0ub4dor" + "9x" + ASPAS + ";";
    expect(regras([fixo, "const senha = process.env.SENHA;", "API_KEY = os.environ['API_KEY']", "const token = '<seu-token-aqui>';", "<input type='password' name='password' placeholder='senha1234'>", "password: 'changeme123'"].join("\n"))).toEqual(["1:segredo"]);
    expect(revisarSeguranca(fixo)[0]).toMatchObject({ categoria: "A07", gravidade: "alta", texto: "Senha ou chave escrita no código." });
  });
  it("não acusa o que é seguro: consulta com parâmetro, texto fixo, regex.exec, safe_load, localhost e comentário", () => {
    const ok = ["db.query('SELECT * FROM users WHERE id = ?', [id]);", "el.textContent = nome;", "el.innerHTML = '';", "const m = /a(b)/.exec(texto);", "cfg = yaml.safe_load(texto)", "cfg = yaml.load(texto, Loader=yaml.SafeLoader)", "fetch('http://localhost:3000/api');", "// eval(req.body) seria um erro", "# os.system('rm ' + x)", "execFile('convert', [arquivo, 'saida.png']);", "const id = crypto.randomUUID();", "jwt.verify(tok, chave, { algorithms: ['HS256'] });", "if (el.innerHTML === texto) return;", "subprocess.run(['ls', pasta])", "const xmlns = 'http://www.w3.org/2000/svg';"].join("\n");
    expect(regras(ok)).toEqual([]);
  });
  it("aspas mistas no SQL e HTML devolvido direto na resposta (achados no navegador)", () => {
    expect(regras(["const l = await db.query(\"SELECT * FROM u WHERE nome = '\" + req.query.nome + \"'\");", "res.send('<h1>' + l[0].nome + '</h1>');", "echo \"<p>\" . $_GET['q'];", "res.send('<h1>Olá</h1>');", "res.send('ok: ' + n);"].join("\n"))).toEqual(["1:sql", "2:html", "3:html"]);
  });
  it("ordena por gravidade e depois por linha, resume e escreve o texto; vazio não quebra", () => {
    const a = revisarSeguranca("const u = 'http://a.exemplo.com';\nx = md5(s)\neval(entrada)\n");
    expect(a.map((x) => `${x.gravidade}:${x.linha}`)).toEqual(["alta:3", "media:2", "baixa:1"]);
    expect(resumoDaRevisao(a, 3)).toBe("3 linhas lidas: 3 achados (1 de gravidade alta, 1 média, 1 baixa)."); expect(resumoDaRevisao([], 1)).toBe(`1 linha lida: nenhum dos ${TOTAL_DE_REGRAS} padrões apareceu.`);
    expect(revisaoEmTexto(a, 3)).toContain("Linha 3 [Alta] A03 Injeção: Executa texto como código.\n  eval(entrada)\n  Conserto: Não monte código"); expect(revisarSeguranca("")).toEqual([]); expect(TOTAL_DE_REGRAS).toBe(16);
  });
});

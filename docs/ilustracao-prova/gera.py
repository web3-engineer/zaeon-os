# Gera as camadas do rim como arquivos de assunto que só crescem (mesmos ids de peça). Uso: gera.py <pasta> <camada 0..3>
import json, math, sys, pathlib
pasta, C = pathlib.Path(sys.argv[1]), int(sys.argv[2])

# pirâmides em leque em volta do seio renal: base perto do córtex, ponta no cálice
ANG = [90, 52, 18, 0, -18, -52, -90]
def base(t): r = math.radians(t); return [round(0.4 + 1.8*math.cos(r), 2), round(5.5*math.sin(r), 2), 0]
def ponta(t): r = math.radians(t); return [round(0.4 + 0.9*math.cos(r), 2), round(4.3*math.sin(r), 2), 0]
cones = [{"path": [base(t), ponta(t)], "radius": [0.72, 0.28]} for t in ANG]
cones += [{"path": [[-1.1, 4.6, 0], [-0.4, 3.5, 0]], "radius": [0.72, 0.28]}, {"path": [[-1.1, -4.6, 0], [-0.4, -3.5, 0]], "radius": [0.72, 0.28]}]

calices = [
  {"path": [[-3.0, -0.9, 0], [-1.0, -0.3, 0], [0.2, 0, 0]], "radius": [0.55, 0.8, 0.9]},
  {"path": [[0.2, 0, 0], [0.3, 2.2, 0], [0.4, 3.7, 0]], "radius": [0.7, 0.45, 0.36]},
  {"path": [[0.2, 0, 0], [0.3, -2.2, 0], [0.4, -3.7, 0]], "radius": [0.7, 0.45, 0.36]},
  {"path": [[0.2, 0, 0], [1.1, 0, 0]], "radius": [0.5, 0.32]},
  {"path": [[0.3, 1.3, 0], [1.1, 1.3, 0]], "radius": [0.4, 0.3]}, {"path": [[0.3, -1.3, 0], [1.1, -1.3, 0]], "radius": [0.4, 0.3]},
  {"path": [[0.3, 2.9, 0], [0.85, 3.3, 0]], "radius": [0.38, 0.3]}, {"path": [[0.3, -2.9, 0], [0.85, -3.3, 0]], "radius": [0.38, 0.3]},
  {"path": [[0.3, 3.0, 0], [-0.3, 3.4, 0]], "radius": [0.36, 0.3]}, {"path": [[0.3, -3.0, 0], [-0.3, -3.4, 0]], "radius": [0.36, 0.3]}]

corpo = {"type": "body", "name": "rind-body", "cut": "front", "material": "tissue-dark", "skin": {"thickness": 0.12, "material": "tissue-white"},
  "limbs": [{"path": [[0, 4.4, 0], [0.9, 0, 0], [0, -4.4, 0]], "radius": [[2.8, 2.3], [3.0, 2.7], [2.8, 2.3]]}],
  "hollows": [{"name": "basin", "part": "way-out", "material": "membrane", "limbs": calices}],
  "inlays": [{"name": "cones", "part": "core", "material": "muscle", "pattern": "lines", "limbs": cones}]}

ureter = {"type": "body", "name": "duct", "cut": "front", "material": "membrane",
  "limbs": [{"path": [[-1.2, -0.4, 0], [-2.6, -1.0, 0], [-3.3, -3.2, 0], [-3.1, -8.0, 0]], "radius": [0.75, 0.62, 0.44, 0.4], "ends": ["round", "cut"]}],
  "hollows": [{"name": "duct-inside", "limbs": [{"path": [[-1.2, -0.4, 0], [-2.6, -1.0, 0], [-3.3, -3.2, 0], [-3.1, -8.6, 0]], "radius": [0.55, 0.44, 0.3, 0.27]}]}]}

P_ART = [[-6.6, 1.9, 0.9], [-4.4, 1.3, 0.85], [-2.6, 0.75, 0.5], [-1.3, 0.5, 0.25]]
P_VEIA = [[-6.6, 0.3, 1.5], [-4.4, 0.15, 1.4], [-2.5, 0.0, 0.9], [-1.2, 0.0, 0.4]]
arteria = [{"type": "tube", "name": "way-in", "path": P_ART, "radius": [0.4, 0.4, 0.36, 0.3], "material": "artery"}]
ENTRE = [[[0.82, 4.6, 0], [1.3, 6.1, 0]], [[1.6, 2.6, 0], [2.4, 3.5, 0]], [[1.9, 0.85, 0], [3.2, 0.9, 0]],
         [[1.9, -0.85, 0], [3.2, -0.9, 0]], [[1.6, -2.6, 0], [2.4, -3.5, 0]], [[0.82, -4.6, 0], [1.3, -6.1, 0]]]

partes = [
  {"id": "rind", "name": "Córtex", "shapes": [corpo]},
  {"id": "core", "name": "Pirâmides", "shapes": []},
  {"id": "way-out", "name": "Pelve renal", "shapes": [ureter]},
  {"id": "artery", "name": "Artéria renal", "shapes": arteria}]
fluxos = [
  {"id": "in", "kind": "blood-red", "rate": "always", "count": 30, "spread": 0.2, "path": [[-7.6, 2.2, 0.9]] + P_ART},
  {"id": "out", "kind": "oil", "rate": "always", "count": 26, "spread": 0.15, "path": [[0.2, 0, 0.1], [-1.2, -0.4, 0.1], [-2.6, -1.0, 0.1], [-3.3, -3.2, 0.1], [-3.1, -8.0, 0.1], [-3.1, -9.2, 0.1]]}]
rotulos = [
  {"part": "artery", "text": "traz o sangue a limpar, cerca de um litro por minuto."},
  {"part": "rind", "text": "guarda os filtros que tiram água e resíduos do sangue."},
  {"part": "core", "text": "recuperam a água e deixam a urina concentrada."},
  {"part": "way-out", "text": "recolhe a urina pronta, como um funil."}]
nomes = [{"part": "way-out", "shape": "duct", "name": "Ureter"}, {"part": "rind", "shape": "rind-body", "name": "Cápsula"}]
passos = [
  {"name": "Chega", "caption": "O sangue entra pela artéria renal, que sai direto da aorta.", "zone": ["artery"], "flows": [{"flow": "in"}], "mark": "in", "lens": {"caption": "Artéria renal entrando no hilo"}},
  {"name": "Filtra", "caption": "No córtex, filtros minúsculos tiram do sangue água, sais e resíduos.", "zone": ["rind"], "lens": {"caption": "Córtex, a camada de fora"}},
  {"name": "Recupera", "caption": "Nas pirâmides, quase toda essa água volta para o sangue.", "zone": ["core"], "lens": {"caption": "Pirâmides em leque"}},
  {"name": "Sai", "caption": "O que sobra é urina: pinga na pelve renal e desce pelo ureter.", "zone": ["way-out"], "flows": [{"flow": "out"}], "mark": "out", "lens": {"caption": "Pelve renal, o funil"}}]
conhecido = ["rind-body", "cones", "duct", "way-in"]
simpl = ["Simplificado: nove pirâmides; um rim de verdade tem de oito a dezoito."]

if C >= 1:   # por dentro: veia, os ramos que correm entre as pirâmides, os filtros
    partes[3]["shapes"].append({"type": "vessels", "name": "branches", "on": "rind-body", "side": "cut", "from": [-1.0, 0.45, 0], "to": ENTRE, "width": 0.22, "twigs": 6, "branches": 2, "material": "artery"})
    partes.append({"id": "vein", "name": "Veia renal", "shapes": [
        {"type": "tube", "name": "way-back", "path": P_VEIA, "radius": [0.5, 0.5, 0.44, 0.36], "material": "vein"},
        {"type": "vessels", "name": "vein-branches", "on": "rind-body", "side": "cut", "from": [-0.9, -0.05, 0], "to": [[[p[0] - 0.22, p[1] * 0.93, 0] for p in r] for r in ENTRE], "width": 0.24, "twigs": 5, "branches": 2, "material": "vein"}]})
    partes[0]["shapes"].append({"type": "units", "name": "knots", "in": "rind-body", "kind": "knots", "count": 44, "size": 0.15, "material": "artery"})
    fluxos.append({"id": "back", "kind": "blood-blue", "rate": "always", "count": 30, "spread": 0.2, "path": list(reversed(P_VEIA)) + [[-7.6, 0.4, 1.5]]})
    rotulos.append({"part": "vein", "text": "leva embora o sangue já limpo, de volta ao coração."})
    nomes.insert(0, {"part": "rind", "shape": "knots", "name": "Glomérulos"})
    nomes.insert(1, {"part": "artery", "shape": "branches", "name": "Ramos entre pirâmides"})
    passos[1]["lens"] = {"look": ["knots"], "caption": "Glomérulos, os filtros"}
    passos.insert(3, {"name": "Volta", "caption": "O sangue limpo junta-se em veias e sai pela veia renal.", "zone": ["vein"], "flows": [{"flow": "back"}], "lens": {"caption": "Veia renal saindo do hilo"}})
    conhecido.append("way-back")
    passos[-1]["lens"]["hide"] = ["vein-branches"]
    simpl = ["Simplificado: os glomérulos são um milhão por rim; aqui, poucos e ampliados."]

if C >= 2:   # funcionando: os túbulos, e o caminho do filtrado até virar urina
    partes[0]["shapes"].append({"type": "units", "name": "fine-tubes", "in": "rind-body", "kind": "tubes", "from": "knots", "into": "cones", "size": 0.26, "width": 0.05, "material": "fat"})
    partes[0]["shapes"].append({"type": "units", "name": "one-filter", "in": "rind-body", "kind": "knots", "at": [[3.25, -2.3, 0]], "size": 0.5, "material": "artery"})
    fluxos.append({"id": "drip", "kind": "oil", "rate": "always", "count": 18, "spread": 0.1, "speed": 0.5, "path": [[2.9, 0, 0.1], [1.3, 0, 0.1], [0.2, 0, 0.1]]})
    nomes.insert(1, {"part": "rind", "shape": "fine-tubes", "name": "Túbulos"})
    passos[1]["lens"] = {"look": ["one-filter"], "caption": "Glomérulos: um, bem de perto", "zoom": 1.4}
    passos[2] = {"name": "Recupera", "caption": "Cada filtro despeja num túbulo, que desce pela pirâmide e devolve a água.", "zone": ["core", "rind"], "lens": {"look": ["fine-tubes", "cones"], "caption": "Túbulos descendo às pirâmides"}}
    passos.insert(3, {"name": "Goteja", "caption": "Na ponta de cada pirâmide a urina goteja para um cálice.", "zone": ["core", "way-out"], "flows": [{"flow": "drip"}], "lens": {"look": ["basin"], "caption": "Pelve renal recebendo as gotas", "hide": ["branches", "vein-branches"]}})
    simpl = ["Simplificado: glomérulos e túbulos são um milhão por rim; aqui, poucos e ampliados."]

NIDDK = {"name": "NIDDK, Your Kidneys", "url": "https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work"}
caixas, fatos = None, "offline"
if C >= 3:   # completa: caixas laterais e fato, cada um com fonte lida e frase copiada da página
    caixas = [
      {"title": "Um dia de trabalho", "kind": "related object",
       "captions": ["Num só dia, os rins filtram cerca de 140 litros de sangue.", "Só um ou dois litros viram urina; o resto volta ao corpo."],
       "bookPicture": {"turn": -20, "tilt": 12, "items": [{"prop": "bloodCells"}]},
       "sources": [dict(NIDDK, quote=["In a single day, your kidneys filter about 150 quarts of blood.", "Only 1 to 2 quarts become urine."])]},
      {"title": "Viver com um só", "kind": "related object",
       "captions": ["A maioria das pessoas com um rim só leva uma vida cheia e saudável."],
       "bookPicture": {"turn": -18, "tilt": 12, "ground": "none", "items": [{"prop": "machine", "paint": {"rind": "brown", "core": "rose", "way-out": "yellow"}}]},
       "sources": [{"name": "National Kidney Foundation, Living With One Kidney", "url": "https://www.kidney.org/kidney-topics/living-one-kidney", "quote": "Most people live full, healthy lives with one kidney."}]}]
    fatos = [{"text": "Cada rim tem cerca de um milhão de filtros minúsculos, chamados néfrons.",
              "bookPicture": {"turn": -24, "tilt": 12, "items": [{"prop": "microscope"}]},
              "source": dict(NIDDK, quote="Each of your kidneys is made up of about a million filtering units called nephrons.")}]

d = {"format": "illustrate/1", "space": "xyz", "seen": "front", "floats": True,
  "meta": {"language": "pt", "english": "kidney", "title": "O rim",
    "intro": "O rim é o filtro do sangue. Todo o sangue do corpo passa por ele muitas vezes por dia: o que serve volta, o que sobra vira urina.",
    "drawingLabel": "Um rim esquerdo visto de frente e cortado ao meio, com o córtex por fora, as pirâmides em leque, a pelve renal e o ureter descendo.",
    "opening": "Aperte play para ver o caminho do sangue, um passo de cada vez."},
  "cut": {"boxes": {"front": {"front": 0}}},
  "parts": partes, "flows": fluxos,
  "likeness": {"size": [54, 106, 43], "of": "rind-body", "structure": "kidney", "knownBy": conhecido,
               "proportions": [{"what": "largura do rim pelo seu comprimento", "measure": ["width", "length"], "of": ["rind-body", "wide"], "to": ["rind-body", "high"]}]},
  "labels": rotulos, "names": nomes, "steps": passos, "facts": fatos, "simplified": simpl}
if caixas: d["boxes"] = caixas
pasta.mkdir(parents=True, exist_ok=True)
(pasta / f"rim-c{C}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
print("escrito", pasta / f"rim-c{C}.json", "peças", len(partes), "passos", len(passos), "rótulos", len(rotulos), "nomes", len(nomes))

#!/usr/bin/env python3
"""
Módulo 4: carrega as tabelas oficiais de composição de alimentos (a "estante").

Lê os ficheiros descarregados dos sites oficiais e escreve um ficheiro SQL que
insere (ou atualiza) as linhas da tabela food_composition. Valores por 100 g.

Uso (no computador, na raiz do repositório):
  python3 apps/api/scripts/import_foods.py \
      --cofid  "caminho/McCance_Widdowsons_..._2021.xlsx" \
      --insa   "caminho/insa_tca.xlsx" \
      --taco   "caminho/Taco-4a-Edicao.xlsx" \
      --efsa-es "caminho/Espanha-European Food Composition Dashboard.csv" \
      --usda   "caminho/pasta_foundation_csv" "caminho/pasta_sr_legacy_csv" \
      --out    apps/api/migrations/0004_tabelas_alimentos.sql

Fontes e licenças (verificadas em 2026-12-02, ver docs/MODULO-4.md):
  CoFID (UK)  Open Government Licence v3: uso comercial com atribuição.
  USDA FDC    Domínio público (CC0): pedem que se cite a fonte.
  INSA (PT)   O ficheiro pede a fonte visível onde os dados aparecem (a app mostra-a).
              Uso comercial ainda por confirmar com o INSA (decisão do Carlos, 2026-12-03).
  TACO (BR)   Descarga livre, sem termos escritos. EFSA (ES): reutilização autorizada citando a EFSA.
  BEDCA (ES)  Fica de fora: uso comercial exige autorização expressa da AESAN.

Precisa de: pip install openpyxl
"""
import argparse, csv, json, os, re, sys

KEYS = ["energyKcal", "proteinG", "carbsG", "sugarsG", "fatG", "saturatedFatG", "fiberG", "saltG",
        "calciumMg", "ironMg", "potassiumMg", "magnesiumMg"]


# Nutrientes alargados (vitaminas, gorduras, minerais...). Ficam na coluna "ext" (JSON) de food_composition;
# só entram os que a tabela do país mede (o resto não existe no JSON: "a tabela não tem este valor").
EXT = ["cholesterolMg", "monoFatG", "polyFatG", "transFatG", "starchG", "waterG", "vitaminAUg", "vitaminDUg",
       "vitaminEMg", "vitaminKUg", "vitaminCMg", "thiaminMg", "riboflavinMg", "niacinMg", "vitaminB6Mg",
       "vitaminB12Ug", "folateUg", "phosphorusMg", "zincMg", "copperMg", "seleniumUg", "iodineUg", "manganeseMg",
       "sodiumMg"]


def num(v):
    """Números das tabelas: 'Tr' (vestígios) e 'N' (não medido) contam como 0."""
    if v is None:
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", ".")
    m = re.match(r"^\d*\.?\d+", s)
    return float(m.group(0)) if m else 0.0


def finish(d, gaps=False):
    """gaps=True: nutriente que a tabela não tem fica null (a API completa com a estimativa da IA)."""
    if not d.get("fiberG") and d.get("nspG"):
        d["fiberG"] = d["nspG"]  # CoFID: sem fibra AOAC, usa a NSP (método antigo, dá valores um pouco mais baixos)
    if d.get("sodiumMg") is not None and not d.get("saltG"):
        d["saltG"] = d["sodiumMg"] * 2.5 / 1000
    ext = {k: round(d[k], 3) for k in EXT if d.get(k) is not None}
    if gaps:
        core = {k: (round(d[k], 2) if d.get(k) is not None else None) for k in KEYS}
    else:
        core = {k: round(d.get(k) or 0.0, 2) for k in KEYS}
    return core, ext


def num_or_none(v):
    """Como num(), mas 'NA', '*' e vazio (não medido) ficam None; 'Tr' (vestígios) conta 0."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", ".")
    if s.lower().startswith("tr"):
        return 0.0
    m = re.match(r"^\d*\.?\d+", s)
    return float(m.group(0)) if m else None


# ---------- CoFID (Excel com várias folhas, uma linha por alimento) ----------

COFID_COLS = {
    "energyKcal": r"^energy \(kcal\)",
    "proteinG": r"^protein \(g\)",
    "carbsG": r"^carbohydrate \(g\)",
    "sugarsG": r"^total sugars \(g\)",
    "fatG": r"^fat \(g\)",
    "fiberG": r"^aoac fibre \(g\)",
    "nspG": r"^nsp \(g\)",
    "saturatedFatG": r"^satd fa /100g food \(g\)|^satd fa /100g fd \(g\)|^saturated",
    "sodiumMg": r"^sodium \(mg\)",
    "calciumMg": r"^calcium \(mg\)",
    "ironMg": r"^iron \(mg\)",
    "potassiumMg": r"^potassium \(mg\)",
    "magnesiumMg": r"^magnesium \(mg\)",
}
COFID_EXT = {
    "cholesterolMg": r"^cholesterol \(mg\)", "monoFatG": r"^mono fa /100g food", "polyFatG": r"^poly fa /100g food",
    "transFatG": r"^trans fas /100g food", "starchG": r"^starch \(g\)", "waterG": r"^water \(g\)",
    "vitaminAUg": r"^retinol equivalent", "vitaminDUg": r"^vitamin d \(", "vitaminEMg": r"^vitamin e \(",
    "vitaminKUg": r"^vitamin k1", "vitaminCMg": r"^vitamin c", "thiaminMg": r"^thiamin \(", "riboflavinMg": r"^riboflavin \(",
    "niacinMg": r"^niacin \(", "vitaminB6Mg": r"^vitamin b6", "vitaminB12Ug": r"^vitamin b12", "folateUg": r"^folate \(",
    "phosphorusMg": r"^phosphorus", "zincMg": r"^zinc", "copperMg": r"^copper", "seleniumUg": r"^selenium",
    "iodineUg": r"^iodine", "manganeseMg": r"^manganese",
}


def read_cofid(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    foods = {}
    for ws in wb.worksheets:
        rows = ws.iter_rows(values_only=True)
        header = None
        for row in rows:
            cells = [str(c).strip().lower() if c is not None else "" for c in row]
            if header is None:
                # Algumas folhas (ex.: 1.4 Inorganics) trazem a 1.ª célula vazia em vez de "Food Code".
                if "food name" in cells:
                    header = cells
                    idx_name = cells.index("food name")
                    idx_code = cells.index("food code") if "food code" in cells else 0
                    cols = {k: i for k, rx in COFID_COLS.items() for i, h in enumerate(cells) if re.search(rx, h)}
                    ecols = {k: i for k, rx in COFID_EXT.items() for i, h in enumerate(cells) if re.search(rx, h)}
                continue
            code = row[idx_code]
            if not code or not re.match(r"^\d", str(code)):
                continue  # linhas de unidades/notas por baixo do cabeçalho
            f = foods.setdefault(str(code).strip(), {"name": str(row[idx_name]).strip(), "n": {}})
            for k, i in cols.items():
                if i < len(row) and k not in f["n"]:
                    f["n"][k] = num(row[i])
            for k, i in ecols.items():
                if i < len(row) and k not in f["n"]:
                    v = num_or_none(row[i])
                    if v is not None:
                        f["n"][k] = v
    return [("cofid", code, f["name"], *finish(f["n"])) for code, f in foods.items()]


# ---------- INSA (Portugal): Excel com uma linha por alimento ----------

INSA_COLS = {
    "energyKcal": r"^energia \[kcal\]",
    "proteinG": r"^prote[ií]nas",
    "carbsG": r"^hidratos de carbono",
    "sugarsG": r"^a[cç][uú]cares",
    "fatG": r"^l[ií]pidos",
    "saturatedFatG": r"^[aá]cidos gordos saturados",
    "fiberG": r"^fibra",
    "saltG": r"^sal\b",
    "sodiumMg": r"^s[oó]dio",
    "calciumMg": r"^c[aá]lcio",
    "ironMg": r"^ferro",
    "potassiumMg": r"^pot[aá]ssio",
    "magnesiumMg": r"^magn[eé]sio",
}
INSA_EXT = {
    "cholesterolMg": r"^colesterol", "monoFatG": r"^[aá]cidos gordos monoinsat", "polyFatG": r"^[aá]cidos gordos polinsat",
    "transFatG": r"^[aá]cidos gordos trans", "starchG": r"^amido", "waterG": r"^[aá]gua", "vitaminAUg": r"^vitamina a\b",
    "vitaminDUg": r"^vitamina d\b", "vitaminEMg": r"^α-tocoferol", "vitaminCMg": r"^vitamina c\b", "thiaminMg": r"^tiamina",
    "riboflavinMg": r"^riboflavina", "niacinMg": r"^niacina \[", "vitaminB6Mg": r"^vitamina b6", "vitaminB12Ug": r"^vitamina b12",
    "folateUg": r"^folatos", "phosphorusMg": r"^f[oó]sforo", "zincMg": r"^zinco", "seleniumUg": r"^sel[eé]nio", "iodineUg": r"^iodo",
}


def read_insa(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.worksheets[0]
    out, cols = [], None
    for row in ws.iter_rows(values_only=True):
        cells = [re.sub(r"\s+", " ", str(c)).strip().lower() if c is not None else "" for c in row]
        if cols is None:
            if cells and cells[0] == "cod":
                cols = {k: i for k, rx in INSA_COLS.items() for i, h in enumerate(cells) if re.search(rx, h)}
                ecols = {k: i for k, rx in INSA_EXT.items() for i, h in enumerate(cells) if re.search(rx, h)}
            continue
        if not row[0] or not row[1]:
            continue
        n = {k: num(row[i]) for k, i in cols.items() if i < len(row)}
        for k, i in ecols.items():
            v = num_or_none(row[i]) if i < len(row) else None
            if v is not None:
                n[k] = v
        out.append(("insa", str(row[0]).strip(), str(row[1]).strip(), *finish(n)))
    return out


# ---------- TACO (Brasil, 4.ª edição): folha principal + folha de ácidos gordos ----------
# Não tem açúcares: ficam null e a API usa a estimativa da IA.

def read_taco(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    main, fats = wb.worksheets[0], wb.worksheets[1]
    sat, fat_ext = {}, {}
    for row in fats.iter_rows(values_only=True):
        if isinstance(row[0], (int, float)):
            sat[int(row[0])] = num_or_none(row[2])
            tr = [num_or_none(row[i]) for i in (23, 24) if i < len(row)]
            tr = [t for t in tr if t is not None]
            fat_ext[int(row[0])] = {"monoFatG": num_or_none(row[3]), "polyFatG": num_or_none(row[4]), "transFatG": sum(tr) if tr else None}
    cols = {"energyKcal": 3, "proteinG": 5, "fatG": 6, "carbsG": 8, "fiberG": 9, "calciumMg": 11, "magnesiumMg": 12,
            "ironMg": 16, "sodiumMg": 17, "potassiumMg": 18}
    ecols = {"waterG": 2, "cholesterolMg": 7, "manganeseMg": 14, "phosphorusMg": 15, "copperMg": 19, "zincMg": 20,
             "vitaminAUg": 23, "thiaminMg": 24, "riboflavinMg": 25, "vitaminB6Mg": 26, "niacinMg": 27, "vitaminCMg": 28}
    out = []
    for row in main.iter_rows(values_only=True):
        if not isinstance(row[0], (int, float)) or not row[1]:
            continue
        n = {k: num_or_none(row[i]) for k, i in cols.items()}
        n.update({k: num_or_none(row[i]) for k, i in ecols.items()})
        n.update(fat_ext.get(int(row[0]), {}))
        n["saturatedFatG"] = sat.get(int(row[0]))
        n["sugarsG"] = None
        if n["energyKcal"] is None:
            continue
        out.append(("taco", str(int(row[0])), re.sub(r"\s+", " ", str(row[1])).strip(), *finish(n, gaps=True)))
    return out


# ---------- EFSA Food Composition Dashboard (CSV UTF-16, uma linha por nutriente) ----------
# Usado para Espanha (a BEDCA exige autorização). Valores repetidos para o mesmo alimento: média.

EFSA_CODES = {"ENERC": "energyKcal", "PROT": "proteinG", "CHO": "carbsG", "SUGAR": "sugarsG", "FAT": "fatG",
              "FASAT": "saturatedFatG", "FIBT": "fiberG", "NA": "sodiumMg", "CA": "calciumMg", "FE": "ironMg",
              "K": "potassiumMg", "MG": "magnesiumMg",
              "CHORL": "cholesterolMg", "FAMS": "monoFatG", "FAPU": "polyFatG", "FATRS": "transFatG", "STARCH": "starchG",
              "WATER": "waterG", "VITA": "vitaminAUg", "VITD": "vitaminDUg", "VITE": "vitaminEMg", "VITC": "vitaminCMg",
              "THIA": "thiaminMg", "RIBF": "riboflavinMg", "NIAEQ": "niacinMg", "VITB6": "vitaminB6Mg",
              "VITB12": "vitaminB12Ug", "FOL": "folateUg", "P": "phosphorusMg", "ZN": "zincMg", "CU": "copperMg",
              "SE": "seleniumUg", "ID": "iodineUg", "MN": "manganeseMg"}


def to_unit(v, unit, key):
    """Converte "Milligram/kilogram", "Gram/100 gram"... para a unidade da chave (G, Mg ou Ug) por 100 g."""
    mass = {"gram": 1.0, "milligram": 1e-3, "microgram": 1e-6}
    want = 1.0 if key.endswith("G") else (1e-3 if key.endswith("Mg") else 1e-6)
    m = re.match(r"^(gram|milligram|microgram)/(.+)$", unit.strip().lower())
    if not m:
        return v
    per = {"100 gram": 100.0, "kilogram": 1000.0, "100 millilitre": 100.0, "millilitre": 1.0}.get(m.group(2))
    if per is None:
        return v
    return v * mass[m.group(1)] / want * (100.0 / per)


def read_efsa(path, prefix):
    foods, vals = {}, {}
    with open(path, newline="", encoding="utf-16") as f:
        for r in csv.DictReader(f):
            key = EFSA_CODES.get(r["Component code"])
            v = num_or_none(r["Value"])
            if not key or v is None:
                continue
            unit = r["Value unit"].lower()
            if key == "energyKcal":
                if unit.startswith("kilojoule"):
                    v = v / 4.184
            else:
                v = to_unit(v, r["Value unit"], key)
            code = r["FoodEx2 code"].strip()
            foods[code] = r["FoodEx2 name"].strip()
            vals.setdefault(code, {}).setdefault(key, []).append(v)
    out = []
    for code, name in foods.items():
        n = {k: sum(v) / len(v) for k, v in vals[code].items()}
        if n.get("energyKcal") is None:
            continue
        out.append(("efsa", f"{prefix}-{code}", name, *finish(n, gaps=True)))
    return out


# ---------- USDA FoodData Central (CSV: food.csv + food_nutrient.csv) ----------

USDA_IDS = {
    "1008": "energyKcal", "2047": "energyKcal", "2048": "energyKcal",
    "1003": "proteinG", "1005": "carbsG", "2000": "sugarsG", "1063": "sugarsG", "1004": "fatG",
    "1258": "saturatedFatG", "1079": "fiberG", "1093": "sodiumMg", "1087": "calciumMg",
    "1089": "ironMg", "1092": "potassiumMg", "1090": "magnesiumMg",
    "1253": "cholesterolMg", "1292": "monoFatG", "1293": "polyFatG", "1257": "transFatG", "1009": "starchG",
    "1051": "waterG", "1106": "vitaminAUg", "1114": "vitaminDUg", "1109": "vitaminEMg", "1185": "vitaminKUg",
    "1162": "vitaminCMg", "1165": "thiaminMg", "1166": "riboflavinMg", "1167": "niacinMg", "1175": "vitaminB6Mg",
    "1178": "vitaminB12Ug", "1177": "folateUg", "1091": "phosphorusMg", "1095": "zincMg", "1098": "copperMg",
    "1103": "seleniumUg", "1100": "iodineUg", "1101": "manganeseMg",
}


def read_usda(folder):
    def find(name):
        for root, _, files in os.walk(folder):
            if name in files:
                return os.path.join(root, name)
        sys.exit(f"Falta {name} em {folder}")

    names = {}
    with open(find("food.csv"), newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r.get("data_type") in ("foundation_food", "sr_legacy_food"):
                names[r["fdc_id"]] = r["description"].strip()
    nut = {}
    with open(find("food_nutrient.csv"), newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            fid, key = r["fdc_id"], USDA_IDS.get(r["nutrient_id"])
            if fid in names and key and r.get("amount"):
                d = nut.setdefault(fid, {})
                if key not in d or r["nutrient_id"] == "1008":  # kcal direto tem prioridade
                    d[key] = num(r["amount"])
    return [("usda", fid, names[fid], *finish(nut[fid])) for fid in names if fid in nut and nut[fid].get("energyKcal") is not None]


def sql_str(s):
    return "'" + s.replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cofid")
    ap.add_argument("--insa")
    ap.add_argument("--taco")
    ap.add_argument("--efsa-es", dest="efsa_es")
    ap.add_argument("--usda", nargs="*", default=[])
    ap.add_argument("--out", required=True)
    ap.add_argument("--ext-only", dest="ext_only", action="store_true",
                    help="Só escreve a coluna ext (nutrientes alargados) com UPDATE: migração 0009.")
    a = ap.parse_args()
    rows = []
    if a.cofid:
        rows += read_cofid(a.cofid)
    if a.insa:
        rows += read_insa(a.insa)
    if a.taco:
        rows += read_taco(a.taco)
    if a.efsa_es:
        rows += read_efsa(a.efsa_es, "ES")
    for folder in a.usda:
        rows += read_usda(folder)
    if not rows:
        sys.exit("Nada para importar.")
    if a.ext_only:
        with open(a.out, "w", encoding="utf-8") as out:
            out.write("-- Nutrientes alargados por alimento (gerado por scripts/import_foods.py --ext-only). Não editar à mão.\n")
            out.write('ALTER TABLE "food_composition" ADD COLUMN IF NOT EXISTS "ext" text;\n')
            todo = [(s_, c, e) for s_, c, _n, _core, e in rows if e]
            for i in range(0, len(todo), 400):
                out.write("--> statement-breakpoint\n")
                values = ",".join(f"({sql_str(s_)},{sql_str(c)},{sql_str(json.dumps(e, separators=(',', ':')))})" for s_, c, e in todo[i:i + 400])
                out.write('UPDATE "food_composition" AS f SET "ext" = v.ext FROM (VALUES ' + values +
                          ') AS v(source, code, ext) WHERE f.source = v.source AND f.code = v.code;\n')
        print("Ext:", len(todo), "alimentos →", a.out)
        return
    rows = [(s_, c, n, core) for s_, c, n, core, _e in rows]
    with open(a.out, "w", encoding="utf-8") as out:
        out.write("-- Tabelas oficiais de composição de alimentos (gerado por scripts/import_foods.py). Não editar à mão.\n")
        out.write("-- CoFID: Contains public sector information licensed under the Open Government Licence v3.0.\n")
        out.write("-- USDA FoodData Central: public domain (CC0 1.0).\n")
        out.write("-- TACO: Tabela Brasileira de Composição de Alimentos, 4.ª ed. NEPA/UNICAMP, 2011.\n")
        out.write("-- EFSA: European Food Composition Database (dados de Espanha). Fonte: EFSA.\n")
        out.write("-- INSA: Fonte: Base de Dados da Composição de Alimentos. Instituto Nacional de Saúde Doutor Ricardo Jorge, I. P.- INSA. v 7.1 - 2026.\n")
        for i in range(0, len(rows), 500):
            if i:
                out.write("--> statement-breakpoint\n")
            chunk = rows[i:i + 500]
            values = ",\n".join(f"({sql_str(s)},{sql_str(c)},{sql_str(n)},{sql_str(json.dumps(v, separators=(',', ':')))})" for s, c, n, v in chunk)
            out.write(f'INSERT INTO "food_composition" ("source","code","name","per100g") VALUES\n{values}\n'
                      'ON CONFLICT ("source","code") DO UPDATE SET "name" = EXCLUDED."name", "per100g" = EXCLUDED."per100g";\n')
    by = {}
    for s, *_ in rows:
        by[s] = by.get(s, 0) + 1
    print("Importados:", by, "→", a.out)


if __name__ == "__main__":
    main()

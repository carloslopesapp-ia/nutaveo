#!/usr/bin/env python3
"""
Módulo 4: carrega as tabelas oficiais de composição de alimentos (a "estante").

Lê os ficheiros descarregados dos sites oficiais e escreve um ficheiro SQL que
insere (ou atualiza) as linhas da tabela food_composition. Valores por 100 g.

Uso (no computador, na raiz do repositório):
  python3 apps/api/scripts/import_foods.py \
      --cofid  "caminho/McCance_Widdowsons_..._2021.xlsx" \
      --usda   "caminho/pasta_foundation_csv" "caminho/pasta_sr_legacy_csv" \
      --out    apps/api/migrations/0004_tabelas_alimentos.sql

Fontes e licenças (verificadas em 2026-12-02, ver docs/MODULO-4.md):
  CoFID (UK)  Open Government Licence v3: uso comercial com atribuição.
  USDA FDC    Domínio público (CC0): pedem que se cite a fonte.
INSA (PT), BEDCA (ES) e TACO (BR) só entram depois de chegar a autorização.

Precisa de: pip install openpyxl
"""
import argparse, csv, json, os, re, sys

KEYS = ["energyKcal", "proteinG", "carbsG", "sugarsG", "fatG", "saturatedFatG", "fiberG", "saltG",
        "calciumMg", "ironMg", "potassiumMg", "magnesiumMg"]


def num(v):
    """Números das tabelas: 'Tr' (vestígios) e 'N' (não medido) contam como 0."""
    if v is None:
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", ".")
    m = re.match(r"^[\d.]+", s)
    return float(m.group(0)) if m else 0.0


def finish(d):
    out = {k: round(d.get(k, 0.0), 2) for k in KEYS}
    if "sodiumMg" in d and not d.get("saltG"):
        out["saltG"] = round(d["sodiumMg"] * 2.5 / 1000, 2)
    return out


# ---------- CoFID (Excel com várias folhas, uma linha por alimento) ----------

COFID_COLS = {
    "energyKcal": r"^energy \(kcal\)",
    "proteinG": r"^protein \(g\)",
    "carbsG": r"^carbohydrate \(g\)",
    "sugarsG": r"^total sugars \(g\)",
    "fatG": r"^fat \(g\)",
    "fiberG": r"^aoac fibre \(g\)",
    "saturatedFatG": r"^satd fa /100g food \(g\)|^satd fa /100g fd \(g\)|^saturated",
    "sodiumMg": r"^sodium \(mg\)",
    "calciumMg": r"^calcium \(mg\)",
    "ironMg": r"^iron \(mg\)",
    "potassiumMg": r"^potassium \(mg\)",
    "magnesiumMg": r"^magnesium \(mg\)",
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
                if "food code" in cells and "food name" in cells:
                    header = cells
                    idx_code, idx_name = cells.index("food code"), cells.index("food name")
                    cols = {k: i for k, rx in COFID_COLS.items() for i, h in enumerate(cells) if re.search(rx, h)}
                continue
            code = row[idx_code]
            if not code or not re.match(r"^\d", str(code)):
                continue  # linhas de unidades/notas por baixo do cabeçalho
            f = foods.setdefault(str(code).strip(), {"name": str(row[idx_name]).strip(), "n": {}})
            for k, i in cols.items():
                if i < len(row) and k not in f["n"]:
                    f["n"][k] = num(row[i])
    return [("cofid", code, f["name"], finish(f["n"])) for code, f in foods.items()]


# ---------- USDA FoodData Central (CSV: food.csv + food_nutrient.csv) ----------

USDA_IDS = {
    "1008": "energyKcal", "2047": "energyKcal", "2048": "energyKcal",
    "1003": "proteinG", "1005": "carbsG", "2000": "sugarsG", "1063": "sugarsG", "1004": "fatG",
    "1258": "saturatedFatG", "1079": "fiberG", "1093": "sodiumMg", "1087": "calciumMg",
    "1089": "ironMg", "1092": "potassiumMg", "1090": "magnesiumMg",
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
    return [("usda", fid, names[fid], finish(nut[fid])) for fid in names if fid in nut and nut[fid].get("energyKcal") is not None]


def sql_str(s):
    return "'" + s.replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cofid")
    ap.add_argument("--usda", nargs="*", default=[])
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    rows = []
    if a.cofid:
        rows += read_cofid(a.cofid)
    for folder in a.usda:
        rows += read_usda(folder)
    if not rows:
        sys.exit("Nada para importar.")
    with open(a.out, "w", encoding="utf-8") as out:
        out.write("-- Tabelas oficiais de composição de alimentos (gerado por scripts/import_foods.py). Não editar à mão.\n")
        out.write("-- CoFID: Contains public sector information licensed under the Open Government Licence v3.0.\n")
        out.write("-- USDA FoodData Central: public domain (CC0 1.0).\n")
        for i in range(0, len(rows), 500):
            chunk = rows[i:i + 500]
            values = ",\n".join(f"({sql_str(s)},{sql_str(c)},{sql_str(n)},{sql_str(json.dumps(v, separators=(',', ':')))})" for s, c, n, v in chunk)
            out.write(f'INSERT INTO "food_composition" ("source","code","name","per100g") VALUES\n{values}\n'
                      'ON CONFLICT ("source","code") DO UPDATE SET "name" = EXCLUDED."name", "per100g" = EXCLUDED."per100g";\n')
            out.write("--> statement-breakpoint\n")
    by = {}
    for s, *_ in rows:
        by[s] = by.get(s, 0) + 1
    print("Importados:", by, "→", a.out)


if __name__ == "__main__":
    main()

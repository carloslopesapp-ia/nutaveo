/**
 * Módulo 6: escreve o SQL que põe cada alimento da tabela food_composition na sua prateleira
 * (coluna "subject"), usando classifyFood() do domínio.
 *
 * Uso (na raiz do repositório):
 *   node --experimental-strip-types apps/api/scripts/classify-foods.mts apps/api/migrations/0004_tabelas_alimentos.sql >> apps/api/migrations/0005_modulo6_dicionario.sql
 *
 * Se as tabelas forem reimportadas, corre outra vez e junta o resultado a uma migração nova.
 */
import { readFileSync } from "node:fs";
import { classifyFood } from "../../../packages/domain/src/foodGroups.ts";

const sql = readFileSync(process.argv[2]!, "utf8");
const rows = [...sql.matchAll(/^\('(\w+)','((?:[^']|'')*)','((?:[^']|'')*)','/gm)].map((m) => ({ source: m[1]!, code: m[2]!, name: m[3]!.replace(/''/g, "'") }));
const bySubject = new Map<string, string[]>();
for (const r of rows) {
  const { subject } = classifyFood(r.name);
  if (subject === "other") continue; // é o valor por defeito da coluna
  (bySubject.get(subject) ?? bySubject.set(subject, []).get(subject)!).push(`('${r.source}','${r.code}')`);
}
const out: string[] = [];
for (const [subject, pairs] of [...bySubject].sort()) {
  out.push(
    `--> statement-breakpoint\nUPDATE "food_composition" AS f SET "subject" = '${subject}' FROM (VALUES ${pairs.join(",")}) AS v("source","code") WHERE f."source" = v."source" AND f."code" = v."code";`,
  );
}
process.stdout.write("\n-- Prateleiras do dicionário (gerado por scripts/classify-foods.mts). Não editar à mão.\n" + out.join("\n") + "\n");

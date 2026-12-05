/**
 * Gera o SQL que copia os 36 exercícios do código (packages/domain + textos nos 5 idiomas) para a base de dados.
 * Usado uma vez para a migração 0017: pnpm --filter @nutaveo/api exec tsx scripts/seed_exercises.ts >> migrations/0017_...sql
 */
import { readFileSync } from "node:fs";
import { exerciseCategories, exercises } from "@nutaveo/domain";
import { locales } from "@nutaveo/i18n";

const root = new URL("../../../packages/i18n/src/", import.meta.url);
const read = (p: string) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const messages = Object.fromEntries(locales.map((l) => [l, read(`locales/${l}.json`)]));
const content = Object.fromEntries(locales.map((l) => [l, read(`content/exercises/${l}.json`).exercises]));
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

const out: string[] = [];
out.push(`--> statement-breakpoint`);
out.push(`INSERT INTO "exercise_category" ("id","slug","names","position") VALUES`);
out.push(
  exerciseCategories
    .map((c, i) => `(${q(`excat_${c}`)},${q(c)},${q(JSON.stringify(Object.fromEntries(locales.map((l) => [l, messages[l][`exercise.cat.${c}`]]))))},${i})`)
    .join(",\n") + ";",
);
out.push(`--> statement-breakpoint`);
out.push(`INSERT INTO "exercise" ("id","slug","category_id","equipment","ages","level","place","sets","measure","amount","rest_sec","per_side","status","texts","position") VALUES`);
out.push(
  exercises
    .map((e, i) => {
      const measure = e.minutes ? "minutes" : e.seconds ? "seconds" : "reps";
      const amount = e.minutes ?? e.seconds ?? e.reps ?? 10;
      const texts = Object.fromEntries(
        locales.map((l) => {
          const t = content[l][e.slug];
          return [l, { title: t.title, summary: t.summary, steps: t.steps, care: t.care ?? "" }];
        }),
      );
      return `(${q(`ex_${e.slug}`)},${q(e.slug)},${q(`excat_${e.category}`)},${q(JSON.stringify(e.equipment))},${q(JSON.stringify(e.ages))},${q(e.level)},${q(e.place)},${e.sets},${q(measure)},${amount},${e.restSec},${e.perSide ? "true" : "false"},'published',${q(JSON.stringify(texts))},${i})`;
    })
    .join(",\n") + ";",
);
process.stdout.write("\n" + out.join("\n") + "\n");

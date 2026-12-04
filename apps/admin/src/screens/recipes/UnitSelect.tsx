/** Lista de unidades de medida (as mais usadas no país primeiro). "q.b." só nos temperos. */
import { preferredUnits, type Country, type IngredientUnit } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { Select } from "@/components/form";
import { useT } from "@/i18n";

export const unitKey = (u: IngredientUnit) => `admin.rb.unit.${u}` as MessageKey;

export function UnitSelect({ country, value, onChange, label, withQb = false }: { country: Country; value: IngredientUnit; onChange: (u: IngredientUnit) => void; label: string; withQb?: boolean }) {
  const t = useT();
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as IngredientUnit)}>
      {preferredUnits(country)
        .filter((u) => withQb || u !== "qb")
        .map((u) => (
          <option key={u} value={u}>
            {t(unitKey(u))}
          </option>
        ))}
    </Select>
  );
}

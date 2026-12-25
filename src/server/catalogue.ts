import manifest from "../../public/assets/garments/manifest.json";
import { garmentSchema } from "@/state/schema";
import { json, type Q } from "./db";

/** Brings the catalogue tables in line with the garment manifest. Repeatable. Run by cron. */
export async function syncCatalogue(q: Q): Promise<number> {
  const garments = (manifest.garments as unknown[]).flatMap((g) => { const r = garmentSchema.safeParse(g); return r.success ? [r.data] : []; });
  if (!garments.length) return 0;
  const data = json(garments), all = "jsonb_array_elements($1::text::jsonb) g";
  await q(`insert into public.materials (id, name) select distinct f, initcap(f) from ${all}, jsonb_array_elements_text((g -> 'fabrics') || jsonb_build_array(g -> 'fabric')) f on conflict do nothing`, [data]);
  await q("delete from public.garments where id not in (select g ->> 'id' from jsonb_array_elements($1::text::jsonb) g)", [data]);
  const list = (k: string) => `array(select jsonb_array_elements_text(g -> '${k}'))`;
  await q(`insert into public.garments (id, name, label, slot, zone, type, default_fit, default_color, material_id, fits, controls, tags, layer, warmth, formality, breathable, gsm, estimate_php_min, estimate_php_max)
    select g ->> 'id', g ->> 'name', g ->> 'label', g ->> 'slot', g ->> 'zone', g ->> 'type', g ->> 'defaultFit', g ->> 'defaultColor', g ->> 'fabric', ${list("fits")}, ${list("controls")}, ${list("tags")},
      (g ->> 'layer')::numeric::int, (g ->> 'warmth')::smallint, (g ->> 'formality')::smallint, (g ->> 'breathable')::boolean, (g ->> 'gsm')::real, (g -> 'estimatePHP' ->> 0)::numeric::int, (g -> 'estimatePHP' ->> 1)::numeric::int from ${all}
    on conflict (id) do update set name = excluded.name, label = excluded.label, slot = excluded.slot, zone = excluded.zone, type = excluded.type, default_fit = excluded.default_fit, default_color = excluded.default_color,
      material_id = excluded.material_id, fits = excluded.fits, controls = excluded.controls, tags = excluded.tags, layer = excluded.layer, warmth = excluded.warmth, formality = excluded.formality,
      breathable = excluded.breathable, gsm = excluded.gsm, estimate_php_min = excluded.estimate_php_min, estimate_php_max = excluded.estimate_php_max, updated_at = now()`, [data]);
  for (const t of ["garment_materials", "garment_variants", "garment_assets"]) await q(`delete from public.${t}`);
  await q(`insert into public.garment_materials select distinct g ->> 'id', f from ${all}, jsonb_array_elements_text(g -> 'fabrics') f`, [data]);
  await q(`insert into public.garment_variants select g ->> 'id', c ->> 'id', c ->> 'name', c ->> 'hex' from ${all}, jsonb_array_elements(g -> 'colors') c on conflict do nothing`, [data]);
  await q(`insert into public.garment_assets select g ->> 'id', k, g ->> k from ${all}, unnest(array['glb', 'thumb']) k where g ->> k is not null`, [data]);
  return garments.length;
}

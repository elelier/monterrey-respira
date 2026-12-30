import { slugifyCityName } from './cityRoutingUtils';

// La base guarda los municipios sin acentos porque así los pide el proveedor.
// Esto solo cambia cómo se muestran; los ids y slugs siguen igual.
const DISPLAY_NAMES: Record<string, string> = {
  'san-pedro-garza-garcia': 'San Pedro Garza García',
  'san-nicolas-de-los-garza': 'San Nicolás de los Garza',
  garcia: 'García',
  'ciudad-benito-juarez': 'Ciudad Benito Juárez',
  'cadereyta-jimenez': 'Cadereyta Jiménez',
};

export function getCityDisplayName(name: string) {
  return DISPLAY_NAMES[slugifyCityName(name)] ?? name;
}

/** Nombra hasta tres municipios; si son más, solo los cuenta. */
export function summarizeCities(names: readonly string[]) {
  const display = names.map(getCityDisplayName);
  if (display.length > 3) return `${display.length} municipios`;
  if (display.length < 2) return display[0] ?? 'tu municipio';
  return `${display.slice(0, -1).join(', ')} y ${display[display.length - 1]}`;
}

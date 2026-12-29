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

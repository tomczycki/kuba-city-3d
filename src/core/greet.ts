/**
 * Imię gracza w powitaniach. `{imie}` – polski wołacz („Cześć Tato!”), `{name}` – w zdaniach po angielsku
 * i hiszpańsku (tam tylko imię dziecka). Dla Gościa znika razem z przecinkiem.
 */
import type { ProfileId } from './save';

const NAMES: Record<ProfileId, { imie: string; name: string }> = {
  kuba: { imie: 'Kuba', name: 'Kuba' },
  tata: { imie: 'Tato', name: '' },
  gosc: { imie: '', name: '' },
};

export function greet(text: string, profile: ProfileId): string {
  const n = NAMES[profile];
  return text.replace(/,? \{(imie|name)\}/g, (m, key: 'imie' | 'name') => (n[key] ? m.replace(`{${key}}`, n[key]) : ''));
}

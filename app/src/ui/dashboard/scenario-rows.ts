// The list of scenarios in the menu, straight from scenarios/scenarios.ts.
import { SCENARIOS, type Scenario } from '../../scenarios/scenarios';
import { element, switchRow, type Row } from './controls';
import type { SettingsPort } from './settings-port';

const NOTE = 'Оберіть, що відбувається в місті. Вмикати й вимикати можна будь-коли.';

export function createScenarioRows(port: SettingsPort['scenarios']): Row[] {
  const list: readonly Scenario[] = SCENARIOS;
  const rows = list.map(({ id, title, description, needs }) => {
    const binding = {
      get: port[id].get,
      set(value: boolean) {
        port[id].set(value);
        for (const row of rows) row.sync();
      },
    };
    const row: Row = switchRow(`bell-settings-${id}`, title, binding, description);
    if (!needs) return row;
    const input = row.element.querySelector('input')!;
    return {
      element: row.element,
      sync() {
        row.sync();
        input.disabled = !port[needs].get();
      },
    };
  });
  return [{ element: element('p', 'dash__note', NOTE), sync: () => undefined }, ...rows];
}

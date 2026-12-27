import { loadCityCatalog } from './export-city';

const { cars } = await loadCityCatalog();
const [id] = Bun.argv.slice(2);
const result = id === undefined ? cars.map(c => c.id) : cars.find(c => c.id === id);
if (!result) {
  console.error('Unknown model ID. Run bun scripts/inspect.ts for valid IDs.');
  process.exit(1);
}
console.log(JSON.stringify(result, null, 2));

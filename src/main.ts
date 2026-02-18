import { createChildLogger } from './shared/logger.js';
import { loadHosts, loadProduct, loadShowPhases, loadTurnPolicy } from './shared/config.js';

const log = createChildLogger('main');

function main() {
  log.info('=== Avatar AI Realtime — Avvio ===');

  // Carica configurazioni
  const hosts = loadHosts();
  const product = loadProduct();
  const phases = loadShowPhases();
  const turnPolicy = loadTurnPolicy();

  // Log host
  for (const host of hosts) {
    log.info(
      { id: host.id, name: host.name, role: host.role },
      `Host caricato: ${host.name} (${host.role})`
    );
  }

  // Log prodotto
  log.info(
    {
      name: product.name,
      price: product.price,
      currency: product.currency,
      priceModel: product.priceModel,
      featuresCount: product.features.length,
      mediaCount: product.media.length,
      keywordsCount: product.keywords.length,
    },
    `Prodotto caricato: ${product.name}`
  );

  // Log fasi show
  log.info(
    { phases: phases.map(p => `${p.phase} (${p.defaultDurationSec}s)`) },
    `Fasi show caricate: ${phases.length} fasi`
  );

  // Log turn policy
  log.info(
    { ...turnPolicy },
    'Turn policy caricata'
  );

  // Riepilogo
  log.info('=== Setup completato — tutto OK ===');
  log.info(`Prodotto: ${product.name} — ${product.priceLabel}`);
  log.info(`Host: ${hosts.map(h => `${h.name} (${h.role})`).join(' + ')}`);
  log.info(`Fasi: ${phases.map(p => p.phase).join(' → ')}`);
}

main();

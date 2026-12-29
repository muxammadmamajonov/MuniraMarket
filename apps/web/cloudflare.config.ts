import { bindings, defineConfig, defineWorker } from 'cf/config';
import { PRODUCTION_TELEGRAM_BOT_USERNAME } from '../../infra/cloudflare/deploy-env.mts';
import { deploymentTarget } from '../../infra/cloudflare/environments.mts';
import {
  apiInternalUrl,
  domainsFrom,
  observability,
  vinextAssets,
} from '../../infra/cloudflare/vinext.mts';

/**
 * Storefront + Telegram Mini App Worker (vinext). `--mode staging` / `--mode production` select
 * the deployment; any other mode is local development against the developer's Core API.
 *
 * The Core API is reached through the `CORE_API` service binding to the gateway's
 * `StorefrontApi` entrypoint (never the public internet; the browser still only talks to this
 * origin). The public hostname comes from `MM_WEB_HOSTNAME` at deploy time; nothing here is
 * secret.
 */
export default defineConfig(({ mode }) => {
  const target = deploymentTarget(mode);
  return {
    worker: defineWorker({
      name: `muniramarket-web${target.suffix}`,
      entrypoint: 'vinext/server/fetch-handler',
      compatibilityDate: '2026-10-30',
      compatibilityFlags: ['nodejs_compat'],
      assets: vinextAssets(),
      domains: domainsFrom(target, 'MM_WEB_HOSTNAME'),
      // Deployed Workers are only reachable on their custom domain: a workers.dev or preview URL
      // would be an extra origin that is not in CSRF_TRUSTED_ORIGINS or the Login Widget domain.
      workersDev: !target.deployed,
      previewUrls: false,
      observability: observability(target),
      env: {
        ASSETS: bindings.assets(),
        CORE_API: target.deployed
          ? bindings.worker({
              worker: `muniramarket-api-gateway${target.suffix}`,
              exportName: 'StorefrontApi',
            })
          : null,
        API_INTERNAL_URL: bindings.text(apiInternalUrl(target)),
        // Browser-visible but never committed. Both Yandex keys are restricted to the storefront
        // HTTP Referer only; JavaScript API loads the map, Geocoder authorizes the lookup.
        YANDEX_MAPS_JAVASCRIPT_API_KEY: bindings.secret(),
        YANDEX_MAPS_GEOCODER_API_KEY: bindings.secret(),
        // Not a secret. Without it a customer in an ordinary browser has no way to verify the phone
        // number, and the Core API refuses their order.
        TELEGRAM_BOT_USERNAME: bindings.text(
          target.production
            ? PRODUCTION_TELEGRAM_BOT_USERNAME
            : (process.env['TELEGRAM_BOT_USERNAME'] ?? ''),
        ),
        // Cloudflare overwrites CF-Connecting-IP on every request; a client cannot set it.
        CLIENT_IP_HEADER: bindings.text('cf-connecting-ip'),
      },
    }),
  };
});

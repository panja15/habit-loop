import { mockProvider } from "./mock.provider.js";
import AppError from "../../utils/appError.js";

const providers = {
  mock: mockProvider,
  strava: {
    name: "strava",
    normalize(payload, integration) {
      return mockProvider.normalize({ ...payload, provider: "strava" }, integration);
    },
  },
  fitbit: {
    name: "fitbit",
    normalize(payload, integration) {
      return mockProvider.normalize({ ...payload, provider: "fitbit" }, integration);
    },
  },
  apple_health: {
    name: "apple_health",
    normalize(payload, integration) {
      return mockProvider.normalize({ ...payload, provider: "apple_health" }, integration);
    },
  },
  google_fit: {
    name: "google_fit",
    normalize(payload, integration) {
      return mockProvider.normalize({ ...payload, provider: "google_fit" }, integration);
    },
  },
};

export function getProviderAdapter(providerName) {
  const adapter = providers[providerName?.toLowerCase()];
  if (!adapter) {
    throw new AppError(
      `Unsupported webhook provider: ${providerName}`,
      400,
      "UNSUPPORTED_PROVIDER",
    );
  }
  return adapter;
}

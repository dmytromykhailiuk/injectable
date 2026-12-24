import type {
  KeyedProvider,
  Provider,
  ProviderClass,
  ProviderFn,
  ProviderOptionBase,
  ResolvedValue,
  UseCreateProvider,
  UseExistingProvider,
  UseValueProvider,
} from "./types";

export const provideValue = <K extends Provider>(
  provide: K,
  useValue: ResolvedValue<K>,
  options?: ProviderOptionBase,
): KeyedProvider<K, UseValueProvider<ResolvedValue<K>>> => ({ provide, useValue, ...options });

export const provideFactory = <K extends Provider>(
  provide: K,
  useCreate: ProviderClass<ResolvedValue<K>> | ProviderFn<ResolvedValue<K>>,
  options?: ProviderOptionBase,
): KeyedProvider<K, UseCreateProvider<ResolvedValue<K>>> => ({ provide, useCreate, ...options });

export const provideExisting = <K extends Provider>(
  provide: K,
  useExisting: Provider<ResolvedValue<K>>,
  options?: ProviderOptionBase,
): KeyedProvider<K, UseExistingProvider<ResolvedValue<K>>> => ({
  provide,
  useExisting,
  ...options,
});

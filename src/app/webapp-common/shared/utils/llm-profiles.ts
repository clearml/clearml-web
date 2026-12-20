import {LlmProfileInfo} from '~/business-logic/model/routers/llmProfileInfo';
import {LlmProfileModelDetail} from '~/business-logic/model/routers/llmProfileModelDetail';

/**
 * One model alias, ready to render: its name, whether it is the profile default, and its
 * human-readable expected cost. A priced alias carries one `costLines` entry per pricing pair (to be
 * listed); an alias with no numbers to list carries a single `costLabel` instead ("Optimized cost"
 * for routed targets, "Unpriced" when the resource carries no price) and no lines. Shared by the
 * AI-endpoints self-service card and the app-launch model picker so both describe a cost identically.
 */
export interface LlmAliasDetailVm {
  name: string;
  isDefault: boolean;
  optimized: boolean;
  unpriced: boolean;
  costLines: string[];
  costLabel: string | null;
}

/** One profile as a launch-form dropdown option. The gateway routes on the profile (a request that
 * names the profile is served the profile's default alias), so the picker offers profiles - not their
 * individual aliases - and submits the profile name as the field's `model`. `id`/`name` are both the
 * profile name the dynamic form reads: the submitted value and the displayed label. */
export interface LlmProfileOption {
  id: string;
  name: string;
}

/**
 * The gateway returns bare per-1M numbers with no currency, so we render them as plain per-1M-token
 * figures rather than money. A priced alias yields one `lines` entry per pricing pair - base, then
 * cache when it is set - so the caller can list them instead of joining them behind a separator.
 * Optimized and unpriced aliases have no numbers to list and yield a single `label` instead.
 */
export function llmAliasCost(optimized: boolean, cost: LlmProfileModelDetail['cost']):
  {lines: string[]; label: string | null} {
  if (optimized) {
    return {lines: [], label: 'Optimized cost'};
  }
  if (!cost) {
    return {lines: [], label: 'Unpriced'};
  }
  const fmt = (n: number | undefined) =>
    new Intl.NumberFormat(undefined, {maximumFractionDigits: 4}).format(n ?? 0);
  const lines = [`${fmt(cost.in_per_1m)} in · ${fmt(cost.out_per_1m)} out / 1M tokens`];
  if (cost.cache_read_per_1m != null || cost.cache_write_per_1m != null) {
    lines.push(`${fmt(cost.cache_read_per_1m)} cache-r · ${fmt(cost.cache_write_per_1m)} cache-w / 1M tokens`);
  }
  return {lines, label: null};
}

/** The aliases a profile offers, each with its default flag and expected-cost label. model_details
 * is index-aligned with models, but a legacy server (pre-2.40) omits it - key by alias name and
 * fall back to a bare alias when a detail is missing. */
export function llmProfileAliasVms(profile: LlmProfileInfo): LlmAliasDetailVm[] {
  const detailByName = new Map<string, LlmProfileModelDetail>(
    (profile.model_details ?? []).map(d => [d.name, d])
  );
  return (profile.models ?? []).map(name => {
    const detail = detailByName.get(name);
    const optimized = !!detail?.optimized;
    const cost = detail?.cost ?? null;
    const priced = !optimized && !!cost && (cost.in_per_1m != null || cost.out_per_1m != null
      || cost.cache_read_per_1m != null || cost.cache_write_per_1m != null);
    const {lines, label} = llmAliasCost(optimized, priced ? cost : null);
    return {
      name,
      // The profile's own default. From API 2.41 `default_model` is the caller's My Setup pick
      // where the profile offers it, and `profile_default_model` keeps the administrator's.
      isDefault: name === (profile.profile_default_model ?? profile.default_model),
      optimized,
      unpriced: !optimized && !priced,
      costLines: lines,
      costLabel: label,
    };
  });
}

/**
 * Map every accessible profile to a launch-form dropdown option. The form submits a single `model`
 * string, and the gateway routes on the profile, so options are keyed by the profile name (both the
 * submitted value and the label): duplicate names are dropped (first wins) to keep `id` unique for
 * tracking and the submitted value unambiguous. `pattern`, when given, filters case-insensitively on
 * the profile name.
 */
export function llmProfilesToOptions(profiles: LlmProfileInfo[], pattern = ''): LlmProfileOption[] {
  const lowered = pattern.toLowerCase();
  const seen = new Set<string>();
  const options: LlmProfileOption[] = [];
  for (const profile of profiles) {
    const name = profile.name ?? '';
    if (seen.has(name)) {
      continue;
    }
    seen.add(name);
    options.push({id: name, name});
  }
  return pattern
    ? options.filter(o => o.name.toLowerCase().includes(lowered))
    : options;
}

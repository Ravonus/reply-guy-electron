#!/usr/bin/env node
/**
 * Generate EDEN_MODELS from Eden models JSON.
 *
 * Usage:
 *   node scripts/gen-eden-models.mjs --in ./models_strict.json --out ./eden-models.ts
 *
 * Notes:
 * - Expects an array of rows. Uses fields:
 *   - subfeature (filter === "chat")
 *   - provider OR litellm_provider OR model prefix before '/'
 *   - model (preferred value for "value")
 * - Falls back gracefully if some fields are missing.
 */

import fs from 'fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.split('=');
    return [k.replace(/^--/, ''), v ?? true];
  })
);

const inPath =
  args.in || args.input || path.join(__dirname, '../models_strict.json');
const outPath =
  args.out || args.output || path.join(__dirname, '../eden-models.ts');

const preferredProviderOrder = [
  'OpenAI',
  'Anthropic',
  'Google (Gemini)',
  'Meta (Llama)',
  'Mistral',
  'Cohere',
  'DeepSeek',
  'Groq (fast inference)',
  // keep others alphabetically after this list
];

const providerPrettyMap = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google (Gemini)',
  meta: 'Meta (Llama)',
  mistral: 'Mistral',
  cohere: 'Cohere',
  deepseek: 'DeepSeek',
  groq: 'Groq (fast inference)',
  xai: 'xAI',
  microsoft: 'Microsoft (Azure OpenAI)',
  perplexity: 'Perplexity',
  reka: 'Reka',
  nvidia: 'NVIDIA',
  fireworks: 'Fireworks',
  together: 'Together AI',
};

function titleCaseWords(s) {
  return s.replace(/\b([a-z])/g, (m, c) => c.toUpperCase());
}

function providerFromRow(row) {
  // try explicit fields first
  let prov = (row.provider ?? row.litellm_provider ?? row.model ?? '')
    .toString()
    .trim()
    .toLowerCase();

  if (prov.includes('/')) prov = prov.split('/')[0]; // take 'openai' from 'openai/gpt-4o'
  prov = prov.replace(/\s+/g, '-');

  const pretty =
    providerPrettyMap[prov] || titleCaseWords(prov.replace(/-/g, ' '));
  return { slug: prov, label: pretty };
}

function normalizeModelValue(row, providerSlug) {
  // Prefer a fully-qualified model id if present
  let v = row.value ?? row.model ?? row.model_id ?? row.name ?? '';

  v = String(v).trim();
  if (!v) return '';

  // If the value lacks a provider prefix, add it.
  if (!v.includes('/') && providerSlug) v = `${providerSlug}/${v}`;
  return v;
}

function prettifyLabelFromValue(value) {
  // Take the right-hand side of provider/model
  const rhs = value.split('/')[1] || value;

  let human = rhs.replace(/[-_]/g, ' ');

  // Fix common numeric patterns
  human = human.replace(/\b(\d)\s+(\d)\b/g, '$1.$2'); // "3 5" -> "3.5" (when slug had -3-5-)
  human = human.replace(/\b(\d+)\s*b\b/gi, (_, d) => `${d}B`); // "70 b" -> "70B"

  // Known tokens
  human = human
    .replace(/\bgpt\b/gi, 'GPT')
    .replace(/\bllama\b/gi, 'Llama')
    .replace(/\bmixtral\b/gi, 'Mixtral')
    .replace(/\bmistral\b/gi, 'Mistral')
    .replace(/\bsonnet\b/gi, 'Sonnet')
    .replace(/\bhaiku\b/gi, 'Haiku')
    .replace(/\bopus\b/gi, 'Opus')
    .replace(/\bturbo\b/gi, 'Turbo')
    .replace(/\bmini\b/gi, 'mini')
    .replace(/\bflash\b/gi, 'Flash')
    .replace(/\bpro\b/gi, 'Pro')
    .replace(/\bnemo\b/gi, 'Nemo')
    .replace(/\bnano\b/gi, 'Nano');

  human = human.replace(/\s+/g, ' ').trim();

  // Capitalize first letter if not already
  if (human && human[0] === human[0].toLowerCase()) {
    human = human[0].toUpperCase() + human.slice(1);
  }
  return human;
}

function isChatRow(row) {
  const sf = String(row.subfeature ?? '')
    .toLowerCase()
    .trim();
  return sf === 'chat' || sf === 'llm-chat' || sf === 'llm_chat';
}

function cmp(a, b) {
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

async function main() {
  const raw = await fs.readFile(inPath, 'utf8');
  /** @type {any[]} */
  const rows = JSON.parse(raw);

  const chatRows = rows.filter(isChatRow);

  // Group by provider label
  /** @type {Map<string, { provider: string, options: {label:string, value:string}[] }>} */
  const groups = new Map();

  for (const r of chatRows) {
    const { slug: provSlug, label: providerLabel } = providerFromRow(r);
    const value = normalizeModelValue(r, provSlug);
    if (!value) continue;

    const label = prettifyLabelFromValue(value);

    if (!groups.has(providerLabel)) {
      groups.set(providerLabel, { provider: providerLabel, options: [] });
    }
    const g = groups.get(providerLabel);

    // de-dupe by value
    if (!g.options.some((o) => o.value === value)) {
      g.options.push({ label, value });
    }
  }

  // Sort options within providers
  for (const g of groups.values()) {
    g.options.sort((a, b) => cmp(a.label, b.label));
  }

  // Order providers: preferred first, then alphabetical for the rest
  const allProviders = Array.from(groups.values());
  const preferred = [];
  const rest = [];
  for (const g of allProviders) {
    if (preferredProviderOrder.includes(g.provider)) preferred.push(g);
    else rest.push(g);
  }
  preferred.sort(
    (a, b) =>
      preferredProviderOrder.indexOf(a.provider) -
      preferredProviderOrder.indexOf(b.provider)
  );
  rest.sort((a, b) => cmp(a.provider, b.provider));

  const EDEN_MODELS = [...preferred, ...rest];

  // Pick a default model (try openai/gpt-4o-mini; else first OpenAI; else first overall)
  const flat = EDEN_MODELS.flatMap((p) => p.options.map((o) => o.value));
  let DEFAULT_MODEL = 'openai/gpt-4o-mini';
  if (!flat.includes(DEFAULT_MODEL)) {
    const openai = EDEN_MODELS.find((p) => p.provider === 'OpenAI');
    DEFAULT_MODEL =
      openai?.options?.[0]?.value || flat[0] || 'openai/gpt-4o-mini';
  }

  const ts = `export const EDEN_MODELS: {
  provider: string;
  options: { label: string; value: string }[];
}[] = ${JSON.stringify(EDEN_MODELS, null, 2)};

export const DEFAULT_MODEL = ${JSON.stringify(DEFAULT_MODEL)};\n`;

  await fs.writeFile(outPath, ts, 'utf8');

  console.log(
    `Wrote ${EDEN_MODELS.length} providers, ${flat.length} models → ${outPath}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

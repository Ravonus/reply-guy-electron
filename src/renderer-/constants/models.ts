export type ModelOpt = { id: string; label: string };
export type ModelGroup = { label: string; models: ModelOpt[] };

export const EDEN_MODELS: ModelGroup[] = [
  {
    label: 'OpenAI',
    models: [
      { id: 'gpt-5', label: 'GPT-5' },
      { id: 'gpt-5-thinking', label: 'GPT-5 Thinking' },
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'gpt-4o-mini', label: 'GPT-4o mini' },
    ],
  },
  {
    label: 'Anthropic',
    models: [
      { id: 'claude-3.7', label: 'Claude 3.7' },
      { id: 'claude-3.5-sonnet', label: 'Claude 3.5 Sonnet' },
    ],
  },
  {
    label: 'Others',
    models: [
      { id: 'o3-mini-high', label: 'o3-mini-high' },
      { id: 'o4-mini-high', label: 'o4-mini-high' },
    ],
  },
];

export const DEFAULT_MODEL = 'gpt-4o-mini';

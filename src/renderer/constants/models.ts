export const EDEN_MODELS = [
  { provider: 'OpenAI', options: [
    { value: 'gpt-5', label: 'GPT-5' },
    { value: 'gpt-5-thinking', label: 'GPT-5 Thinking' },
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-4o-mini', label: 'GPT-4o mini' },
  ]},
  { provider: 'Anthropic', options: [
    { value: 'claude-3.7', label: 'Claude 3.7' },
    { value: 'claude-3.5-sonnet', label: 'Claude 3.5 Sonnet' },
  ]},
  { provider: 'Others', options: [
    { value: 'o3-mini-high', label: 'o3-mini-high' },
    { value: 'o4-mini-high', label: 'o4-mini-high' },
  ]},
];

export const DEFAULT_MODEL = 'gpt-4o-mini';

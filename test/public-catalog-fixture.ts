// Minimal public fields from the three unauthenticated model lists, 2026-12-21.
// The template identities and URLs are from the installed pi-ai 1.10.0.
export const goTemplates = [
  { id: 'minimax-m3', api: 'anthropic-messages', baseUrl: 'https://opencode.ai/inference/go/anthropic', provider: 'opencode-go' },
  { id: 'minimax-m4', api: 'anthropic-messages', baseUrl: 'https://opencode.ai/inference/go/anthropic', provider: 'opencode-go' },
  {
    id: 'gemini-4-argon',
    api: 'google-generative-ai', baseUrl: 'https://opencode.ai/inference/go/google/v1beta',
    provider: 'opencode-go',
  },
  {
    id: 'deepseek-v4.1-flash',
    api: 'openai-completions', baseUrl: 'https://opencode.ai/inference/go/openai/v1',
    provider: 'opencode-go',
  },
  { id: 'grok-4.7', api: 'openai-responses', baseUrl: 'https://opencode.ai/inference/go/openai/v1', provider: 'opencode-go' },
]

export const goPublic = [
  {
    id: 'deepseek-v4.1-flash', type: 'chat',
    limit: { context: 1000000, output: 384000 }, modalities: { input: ['text', 'image/jpeg'] },
    capabilities: { tools: { supported: true }, reasoning: { supported: true, effort: ['low', 'high', 'max'] } },
    api: {
      'chat-completions': { base_url: 'https://opencode.ai/inference/go/openai/v1', sdk: { aisdk: '@ai-sdk/openai-compatible' } },
    },
    recommended_api: 'chat-completions',
  },
  {
    id: 'grok-4.7', type: 'chat',
    limit: { context: 500000, output: 500000 }, modalities: { input: ['text', 'image/jpeg'] },
    capabilities: { tools: { supported: true }, reasoning: { supported: true, effort: ['low', 'medium', 'high', 'xhigh'] } },
    api: {
      responses: { base_url: 'https://opencode.ai/inference/go/openai/v1', sdk: { aisdk: '@ai-sdk/openai' } },
    },
    recommended_api: 'responses',
  },
  {
    id: 'minimax-m3', type: 'chat',
    limit: { context: 1000000, output: 131072 }, modalities: { input: ['text', 'image/jpeg'] },
    capabilities: { tools: { supported: true }, reasoning: { supported: true } },
    api: {
      messages: { base_url: 'https://opencode.ai/inference/go/anthropic/v1', sdk: { aisdk: '@ai-sdk/anthropic' } },
    },
    recommended_api: 'messages',
  },
  {
    id: 'gemini-4-argon', type: 'chat',
    limit: { context: 1048576, output: 65536 }, modalities: { input: ['text', 'image/png'] },
    capabilities: { tools: { supported: true }, reasoning: { supported: true, effort: ['low', 'medium', 'high'] } },
    api: {
      'generate-content': { base_url: 'https://opencode.ai/inference/go/google/v1beta', sdk: { aisdk: '@ai-sdk/google' } },
      interactions: { base_url: 'https://opencode.ai/inference/go/google/v1beta', sdk: { aisdk: '@ai-sdk/google' } },
    },
    recommended_api: 'interactions',
  },
  {
    id: 'minimax-m4', type: 'chat',
    limit: { context: 1000000, output: 262144 }, modalities: { input: ['text', 'image/jpeg'] },
    capabilities: { tools: { supported: true }, reasoning: { supported: true, effort: ['low', 'medium', 'high', 'xhigh', 'max'] } },
    api: {
      'chat-completions': { base_url: 'https://opencode.ai/inference/go/openai/v1', sdk: { aisdk: '@ai-sdk/openai-compatible' } },
      messages: { base_url: 'https://opencode.ai/inference/go/anthropic/v1', sdk: { aisdk: '@ai-sdk/anthropic' } },
    },
    recommended_api: 'chat-completions',
  },
  {
    id: 'jev-1.14', type: 'decision',
    limit: { context: 64000 },
    api: {
      systemone: { base_url: 'https://opencode.ai/inference/go/systemone/v1', sdk: { aisdk: '@ai-sdk/typesafe-ai' } },
    },
    recommended_api: 'systemone',
  },
  {
    id: 'text-embedding-3-small', type: 'embedding',
    limit: { context: 8192, output: 0 },
    api: {
      embeddings: { base_url: 'https://opencode.ai/inference/go/openai/v1', sdk: { aisdk: '@ai-sdk/openai' } },
    },
    recommended_api: 'embeddings',
  },
]

export const goDev = [
  {
    id: 'deepseek-v4.1-flash', tool_call: true,
    provider: { api: 'https://opencode.ai/inference/go/openai/v1' },
    limit: { context: 1000000, output: 384000 },
  },
  {
    id: 'grok-4.7', tool_call: true,
    provider: { npm: '@ai-sdk/openai', api: 'https://opencode.ai/inference/go/openai/v1' },
    limit: { context: 500000, output: 500000 },
  },
  {
    id: 'minimax-m3', tool_call: true,
    provider: { npm: '@ai-sdk/anthropic', api: 'https://opencode.ai/inference/go/anthropic/v1' },
    limit: { context: 1000000, output: 131072 },
  },
  {
    id: 'gemini-4-argon', tool_call: true,
    provider: { npm: '@ai-sdk/google', api: 'https://opencode.ai/inference/go/google/v1beta' },
    limit: { context: 1048576, output: 65536 },
  },
  {
    id: 'minimax-m4', tool_call: true,
    provider: { api: 'https://opencode.ai/inference/go/openai/v1' },
    limit: { context: 1000000, output: 262144 },
  },
]

export const routerPublic = [
  {
    id: 'google/gemini-helium:batch', endpoints: ['/api/v1/batches'],
    context_length: 1048576,
    supported_parameters: ['tools'],
    architecture: { output_modalities: ['text'] },
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1214:batch', endpoints: ['/api/v1/batches'],
    context_length: 1048576,
    supported_parameters: ['tools'],
    architecture: { output_modalities: ['text'] },
  },
  {
    id: 'openai/gpt-6.3-astra:batch', endpoints: ['/api/v1/batches'],
    context_length: 1050000,
    supported_parameters: ['tools'],
    architecture: { output_modalities: ['text'] },
  },
  {
    id: 'aion-labs/aion-2.0', endpoints: ['/api/v1/chat/completions', '/api/v1/completions', '/api/v1/messages', '/api/v1/responses'],
    context_length: 131072,
    supported_parameters: ['tools'],
    architecture: { output_modalities: ['text'] },
  },
]

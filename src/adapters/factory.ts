import { AIProvider, ProviderType } from '../types/adapters.js';
import { AnthropicAdapter } from './anthropic.js';
import { OpenAIAdapter } from './openai.js';
import { DeepSeekAdapter } from './deepseek.js';

const OPENAI_COMPATIBLE_BASE_URLS: Partial<Record<ProviderType, string>> = {
  [ProviderType.OPENAI]: process.env.OPENBATTLE_OPENAI_BASE_URL,
  [ProviderType.ARK]: process.env.OPENBATTLE_ARK_BASE_URL ?? 'https://ark.cn-beijing.volces.com/api/v3',
  [ProviderType.ALI]: process.env.OPENBATTLE_ALI_BASE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  [ProviderType.ZHIPU]: process.env.OPENBATTLE_ZHIPU_BASE_URL ?? 'https://open.bigmodel.cn/api/paas/v4',
  [ProviderType.KIMI]: process.env.OPENBATTLE_KIMI_BASE_URL ?? 'https://api.moonshot.cn/v1',
  [ProviderType.MINMAX]: process.env.OPENBATTLE_MINMAX_BASE_URL ?? 'https://api.minimax.chat/v1',
  [ProviderType.GEMINI]: process.env.OPENBATTLE_GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta/openai',
};

/**
 * Factory for creating AI provider adapters based on provider type
 */
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class AdapterFactory {
  /**
   * Create an AI provider adapter instance based on the specified provider type
   * 
   * @param provider - The provider type (anthropic, openai, deepseek)
   * @param apiKey - The API key for authentication
   * @param modelId - Model id from config
   * @returns An AIProvider instance
   * @throws Error if provider type is invalid
   */
  static create(provider: ProviderType, apiKey: string, modelId?: string): AIProvider {
    switch (provider) {
      case ProviderType.ANTHROPIC:
        return new AnthropicAdapter(apiKey);
      
      case ProviderType.DEEPSEEK:
        return new DeepSeekAdapter(apiKey);

      case ProviderType.OPENAI:
      case ProviderType.ARK:
      case ProviderType.ALI:
      case ProviderType.ZHIPU:
      case ProviderType.KIMI:
      case ProviderType.MINMAX:
      case ProviderType.GEMINI:
        return new OpenAIAdapter(apiKey, {
          providerName: provider,
          model: modelId,
          baseURL: OPENAI_COMPATIBLE_BASE_URLS[provider],
        });
      
      default:
        const _exhaustiveCheck: never = provider;
        throw new Error(`Unknown provider type: ${_exhaustiveCheck}`);
    }
  }
}

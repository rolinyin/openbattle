import OpenAI from 'openai';
import { AIProvider, StreamChunk } from '../types/adapters.js';

interface OpenAIAdapterOptions {
  providerName?: string;
  model?: string;
  baseURL?: string;
}

export class OpenAIAdapter implements AIProvider {
  name = 'openai';
  private client: OpenAI;
  private model = 'gpt-4o';

  constructor(apiKey: string, options: OpenAIAdapterOptions = {}) {
    this.name = options.providerName ?? 'openai';
    this.model = options.model ?? 'gpt-4o';
    this.client = new OpenAI({
      apiKey,
      baseURL: options.baseURL,
    });
  }

  async complete(prompt: string, options?: Record<string, unknown>): Promise<string> {
    const signal = options?.signal instanceof AbortSignal ? options.signal : undefined;
    try {
      const response = await this.client.chat.completions.create(
        {
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 1000
        },
        signal ? { signal } : undefined
      );

      const content = response.choices[0]?.message?.content || '';
      return content;
    } catch (error) {
      if (error instanceof Error) {
        const message = error.message;
        throw new Error(`${this.name} API error: ${message}`);
      }
      throw error;
    }
  }

  async *stream(prompt: string, options?: Record<string, unknown>): AsyncGenerator<StreamChunk> {
    const signal = options?.signal instanceof AbortSignal ? options.signal : undefined;
    try {
      const stream = await this.client.chat.completions.create(
        {
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 1000,
          stream: true
        },
        signal ? { signal } : undefined
      );

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          yield { content, done: false };
        }
      }

      yield { content: '', done: true };
    } catch (error) {
      if (error instanceof Error) {
        const message = error.message;
        throw new Error(`${this.name} streaming error: ${message}`);
      }
      throw error;
    }
  }
}

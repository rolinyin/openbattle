import Anthropic from '@anthropic-ai/sdk';
import { AIProvider, StreamChunk } from '../types/adapters.js';

export class AnthropicAdapter implements AIProvider {
  name = 'anthropic';
  private client: Anthropic;
  private model = 'claude-3-5-sonnet-20241022';

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(prompt: string, options?: Record<string, unknown>): Promise<string> {
    const signal = options?.signal instanceof AbortSignal ? options.signal : undefined;
    try {
      const response = await this.client.messages.create(
        {
          model: this.model,
          max_tokens: 1000,
          messages: [{ role: 'user', content: prompt }]
        },
        signal ? { signal } : undefined
      );

      let content = '';
      for (const block of response.content) {
        if (block.type === 'text') {
          content += block.text;
        }
      }
      return content;
    } catch (error) {
      if (error instanceof Error) {
        const message = error.message;
        throw new Error(`Anthropic API error: ${message}`);
      }
      throw error;
    }
  }

  async *stream(prompt: string, options?: Record<string, unknown>): AsyncGenerator<StreamChunk> {
    const signal = options?.signal instanceof AbortSignal ? options.signal : undefined;
    try {
      const stream = await this.client.messages.stream(
        {
          model: this.model,
          max_tokens: 1000,
          messages: [{ role: 'user', content: prompt }]
        },
        signal ? { signal } : undefined
      );

      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          const chunk = event.delta.text;
          yield { content: chunk, done: false };
        }
      }

      yield { content: '', done: true };
    } catch (error) {
      if (error instanceof Error) {
        const message = error.message;
        throw new Error(`Anthropic streaming error: ${message}`);
      }
      throw error;
    }
  }
}

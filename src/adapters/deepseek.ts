import { AIProvider, StreamChunk } from '../types/adapters.js';

export class DeepSeekAdapter implements AIProvider {
  name = 'deepseek';
  private apiKey: string;
  private baseURL = 'https://api.deepseek.com/v1';
  private model = 'deepseek-chat';

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async complete(prompt: string, options?: Record<string, unknown>): Promise<string> {
    const signal = options?.signal instanceof AbortSignal ? options.signal : undefined;
    try {
      const response = await fetch(`${this.baseURL}/chat/completions`, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 1000
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`DeepSeek API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json() as { choices: Array<{ message?: { content?: string } }> };
      const content = data.choices[0]?.message?.content || '';
      return content;
    } catch (error) {
      if (error instanceof Error) {
        const message = error.message;
        throw new Error(`DeepSeek API error: ${message}`);
      }
      throw error;
    }
  }

  async *stream(prompt: string, options?: Record<string, unknown>): AsyncGenerator<StreamChunk> {
    const signal = options?.signal instanceof AbortSignal ? options.signal : undefined;
    try {
      const response = await fetch(`${this.baseURL}/chat/completions`, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 1000,
          stream: true
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`DeepSeek API error: ${response.status} - ${errorText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body reader available');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value as Uint8Array, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') {
              break;
            }
            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices[0]?.delta?.content;
              if (content) {
                yield { content, done: false };
              }
            } catch {
              // Ignore invalid JSON lines
            }
          }
        }
      }

      yield { content: '', done: true };
    } catch (error) {
      if (error instanceof Error) {
        const message = error.message;
        throw new Error(`DeepSeek streaming error: ${message}`);
      }
      throw error;
    }
  }
}

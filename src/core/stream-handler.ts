import type { Message } from '../types/battle.js';

export interface StreamChunk {
  content: string;
  done: boolean;
  error?: Error;
}

export interface StreamHandlerOptions {
  onChunk?: (chunk: string, modelId: string) => void;
  onComplete?: (modelId: string) => void;
  onError?: (error: Error, modelId: string) => void;
  modelId: string;
}

export class StreamHandler {
  private buffer: string = '';
  private options: StreamHandlerOptions;

  constructor(options: StreamHandlerOptions) {
    this.options = options;
  }

  handle(chunk: StreamChunk): void {
    if (chunk.error) {
      this.handleError(chunk.error);
      return;
    }

    if (chunk.content) {
      this.buffer += chunk.content;
      this.options.onChunk?.(chunk.content, this.options.modelId);
    }

    if (chunk.done) {
      this.handleComplete();
    }
  }

  getBuffer(): string {
    return this.buffer;
  }

  clear(): void {
    this.buffer = '';
  }

  toMessage(role: string = 'assistant'): Message {
    return {
      role,
      content: this.buffer,
      model_id: this.options.modelId,
      timestamp: String(Date.now())
    };
  }

  private handleComplete(): void {
    this.options.onComplete?.(this.options.modelId);
  }

  private handleError(error: Error): void {
    this.options.onError?.(error, this.options.modelId);
  }
}

export function createConsoleStreamHandler(modelId: string): StreamHandler {
  return new StreamHandler({
    modelId,
    onChunk: (chunk: string, id: string) => {
      process.stdout.write(`[${id}] ${chunk}`);
    },
    onComplete: (id: string) => {
      console.log(`\n[${id}] Stream complete`);
    },
    onError: (error: Error, id: string) => {
      console.error(`[${id}] Stream error:`, error.message);
    }
  });
}

export function parseSSEChunk(line: string): string | null {
  if (!line.startsWith('data: ')) {
    return null;
  }

  const data = line.slice(6).trim();

  if (data === '[DONE]') {
    return null;
  }

  try {
    const parsed = JSON.parse(data);
    return parsed.content || parsed.text || null;
  } catch {
    return data;
  }
}

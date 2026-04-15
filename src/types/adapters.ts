export interface StreamChunk {
  content: string;
  done: boolean;
}

export interface AIProvider {
  name: string;
  complete(prompt: string, options?: Record<string, unknown>): Promise<string>;
  stream(prompt: string, options?: Record<string, unknown>): AsyncGenerator<StreamChunk>;
}

export enum ProviderType {
  ANTHROPIC = 'anthropic',
  OPENAI = 'openai',
  DEEPSEEK = 'deepseek',
  ARK = 'ark',
  ALI = 'ali',
  ZHIPU = 'zhipu',
  KIMI = 'kimi',
  MINMAX = 'minmax',
  GEMINI = 'gemini',
}

export class APIError extends Error {
  public code: string;
  public retryable: boolean;

  constructor(message: string, code: string = 'UNKNOWN_ERROR', retryable: boolean = false) {
    super(message);
    this.name = 'APIError';
    this.code = code;
    this.retryable = retryable;
  }
}

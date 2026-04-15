import readline from 'node:readline';

interface SelectChoice<T> {
  name: string;
  value: T;
}

interface KeyInfo {
  name?: string;
  ctrl?: boolean;
}

export async function selectWithEsc<T>(
  message: string,
  choices: SelectChoice<T>[],
  defaultIndex: number = 0
): Promise<T | null> {
  if (choices.length === 0) {
    return null;
  }

  return new Promise<T | null>((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    const boundedDefault = Math.min(Math.max(defaultIndex, 0), choices.length - 1);
    let selectedIndex = boundedDefault;
    let renderedLines = 0;
    let settled = false;

    const draw = (): void => {
      if (renderedLines > 0) {
        stdout.write(`\u001b[${renderedLines}A`);
        stdout.write('\u001b[J');
      }

      const lines: string[] = [message];
      for (let i = 0; i < choices.length; i++) {
        const prefix = i === selectedIndex ? '❯' : ' ';
        lines.push(`${prefix} ${choices[i].name}`);
      }
      lines.push('(Use ↑/↓ to navigate, Enter to confirm, Esc to cancel)');

      stdout.write(`${lines.join('\n')}\n`);
      renderedLines = lines.length;
    };

    const cleanup = (): void => {
      stdin.off('keypress', onKeypress);
      stdin.off('end', onStreamEnd);
      stdin.off('close', onStreamEnd);
      if (stdin.isTTY && wasRawMode !== undefined) {
        stdin.setRawMode(wasRawMode);
      }
      if (wasPaused) {
        stdin.pause();
      }
      stdout.write('\u001b[?25h');
    };

    const settle = (handler: () => void): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      handler();
    };

    const onStreamEnd = (): void => {
      settle(() => resolve(null));
    };

    const onKeypress = (_str: string, key: KeyInfo | undefined): void => {
      if (!key) {
        return;
      }

      if (key.ctrl && key.name === 'c') {
        settle(() => {
          const abortError = new Error('Prompt aborted by user');
          abortError.name = 'AbortPromptError';
          reject(abortError);
        });
        return;
      }

      if (key.name === 'escape') {
        settle(() => resolve(null));
        return;
      }

      if (key.name === 'up') {
        selectedIndex = (selectedIndex - 1 + choices.length) % choices.length;
        draw();
        return;
      }

      if (key.name === 'down') {
        selectedIndex = (selectedIndex + 1) % choices.length;
        draw();
        return;
      }

      if (key.name === 'return' || key.name === 'enter') {
        settle(() => resolve(choices[selectedIndex].value));
      }
    };

    const wasRawMode = stdin.isTTY ? stdin.isRaw : undefined;
    const wasPaused = stdin.isPaused();
    readline.emitKeypressEvents(stdin);
    if (stdin.isTTY) {
      stdin.setRawMode(true);
    }
    stdout.write('\u001b[?25l');
    stdin.resume();
    stdin.on('keypress', onKeypress);
    stdin.on('end', onStreamEnd);
    stdin.on('close', onStreamEnd);
    draw();
  });
}

export async function multiSelectWithEsc<T>(
  message: string,
  choices: SelectChoice<T>[],
  defaultSelected: Set<T> = new Set<T>()
): Promise<Set<T> | null> {
  if (choices.length === 0) {
    return new Set<T>();
  }

  return new Promise<Set<T> | null>((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    let selectedIndex = 0;
    const selected = new Set<T>(defaultSelected);
    let renderedLines = 0;

    const draw = (): void => {
      if (renderedLines > 0) {
        stdout.write(`\u001b[${renderedLines}A`);
        stdout.write('\u001b[J');
      }

      const lines: string[] = [message];
      for (let i = 0; i < choices.length; i++) {
        const pointer = i === selectedIndex ? '❯' : ' ';
        const checked = selected.has(choices[i].value) ? '☑' : '☐';
        lines.push(`${pointer} ${checked} ${choices[i].name}`);
      }
      lines.push('(Use ↑/↓ to navigate, Space to toggle, Enter to save, Esc to cancel)');

      stdout.write(`${lines.join('\n')}\n`);
      renderedLines = lines.length;
    };

    const cleanup = (): void => {
      stdin.off('keypress', onKeypress);
      if (stdin.isTTY && wasRawMode !== undefined) {
        stdin.setRawMode(wasRawMode);
      }
      stdout.write('\u001b[?25h');
    };

    const onKeypress = (_str: string, key: KeyInfo | undefined): void => {
      if (!key) {
        return;
      }

      if (key.ctrl && key.name === 'c') {
        cleanup();
        const abortError = new Error('Prompt aborted by user');
        abortError.name = 'AbortPromptError';
        reject(abortError);
        return;
      }

      if (key.name === 'escape') {
        cleanup();
        resolve(null);
        return;
      }

      if (key.name === 'up') {
        selectedIndex = (selectedIndex - 1 + choices.length) % choices.length;
        draw();
        return;
      }

      if (key.name === 'down') {
        selectedIndex = (selectedIndex + 1) % choices.length;
        draw();
        return;
      }

      if (key.name === 'space') {
        const value = choices[selectedIndex].value;
        if (selected.has(value)) {
          selected.delete(value);
        } else {
          selected.add(value);
        }
        draw();
        return;
      }

      if (key.name === 'return' || key.name === 'enter') {
        cleanup();
        resolve(selected);
      }
    };

    const wasRawMode = stdin.isTTY ? stdin.isRaw : undefined;
    readline.emitKeypressEvents(stdin);
    if (stdin.isTTY) {
      stdin.setRawMode(true);
    }
    stdout.write('\u001b[?25l');
    stdin.on('keypress', onKeypress);
    draw();
  });
}

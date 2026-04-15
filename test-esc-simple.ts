import { select } from '@inquirer/prompts';

async function test() {
  try {
    const result = await select({
      message: 'Select a model:',
      choices: [
        { name: 'GPT-4', value: 'gpt4' },
        { name: 'Claude', value: 'claude' }
      ],
      allowCancel: true,
    });
    console.log('Selected:', result);
  } catch (error: any) {
    console.log('Error name:', error?.name);
    console.log('Error constructor:', error?.constructor?.name);
  }
}

test();

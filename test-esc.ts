import { select, password, confirm } from '@inquirer/prompts';
import chalk from 'chalk';

async function testSelectWithAllowCancel() {
  console.log('\\n=== Test 1: Select with allowCancel === true ===\\n');
  
  try {
    const result = await select({
      message: 'Which model?',
      choices: [
        { name: 'GPT-4', value: 'gpt4' },
        { name: 'Claude', value: 'claude' }
      ],
      allowCancel: true,
    });
    console.log('Selected:', result);
  } catch (error: any) {
    if (error?.name === 'ExitPromptError') {
      console.log(chalk.yellow('❌ ESC pressed - ExitPromptError'));
    } else if (error?.name === 'CancelPromptError') {
      console.log(chalk.yellow('❌ Cancelled - CancelPromptError'));
    } else {
      console.log('Error:', error);
    }
  }
}

async function testSelectWithoutAllowCancel() {
  console.log('\\n=== Test 2: Select without allowCancel ===\\n');
  
  try {
    const result = await select({
      message: 'Which model?',
      choices: [
        { name: 'GPT-4', value: 'gpt4' },
        { name: 'Claude', value: 'claude' }
      ],
    });
    console.log('Selected:', result);
  } catch (error: any) {
    if (error?.name === 'ExitPromptError') {
      console.log(chalk.yellow('❌ ESC pressed - ExitPromptError'));
    } else if (error?.name === 'CancelPromptError') {
      console.log(chalk.yellow('❌ Cancelled - CancelPromptError'));
    } else {
      console.log('Error:', error);
    }
  }
}

async function main() {
  await testSelectWithAllowCancel();
  await testSelectWithoutAllowCancel();
}

main();

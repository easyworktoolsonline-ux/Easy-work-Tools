import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({ window: {} });
for (const file of ['engine', 'tools-1', 'tools-2']) {
  const code = readFileSync(new URL('../assets/ai-write-' + file + '.js', import.meta.url), 'utf8');
  vm.runInContext(code, context);
}
const generate = context.window.__EWT_AIWRITE_TOOLS['trivia-generator'].run;
const input = 'Japan|Tokyo\nKenya|Nairobi\nPortugal|Lisbon\nPeru|Lima\nCanada|Ottawa';

test('each quiz answer matches its supplied pair and the letter in the shuffled choices', () => {
  const answers = new Map(input.split('\n').map(line => line.split('|')));
  const [quiz, key] = generate(input, { count: '5' }).split('ANSWER KEY\n');
  const blocks = quiz.trim().split('\n\n').slice(1);
  assert.equal(blocks.length, answers.size);
  blocks.forEach((block, i) => {
    const [prompt, ...choices] = block.split('\n');
    const correct = key.split('\n')[i].slice(3);
    assert.equal(new Set(choices.map(choice => choice.slice(3))).size, 4);
    assert.ok(choices.includes(correct));
    assert.equal(answers.get(prompt.slice(3)), correct.slice(3));
  });
});

test('invalid rows and duplicate choices cannot create a misleading key', () => {
  assert.throws(() => generate('A|B', {}), /four lines/);
  assert.throws(() => generate(input + '\nExtra|TOKYO', {}), /distinct/);
  assert.doesNotMatch(generate('geography', {}), /ANSWER KEY|Option A/);
});

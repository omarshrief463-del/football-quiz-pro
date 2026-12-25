import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const primaryPath = path.join(root, 'questions.json');
const dataPath = path.join(root, 'data', 'questions.json');
const primaryRaw = fs.readFileSync(primaryPath, 'utf8');
const dataRaw = fs.readFileSync(dataPath, 'utf8');
if (primaryRaw !== dataRaw) {
  throw new Error('questions.json and data/questions.json are not identical.');
}
const questions = JSON.parse(primaryRaw);
if (!Array.isArray(questions) || questions.length !== 550) {
  throw new Error(`Expected 550 server questions; found ${Array.isArray(questions) ? questions.length : 'invalid data'}.`);
}
const ids = new Set();
const texts = new Set();
for (const [i, q] of questions.entries()) {
  if (!q || typeof q !== 'object') throw new Error(`Invalid question at index ${i}.`);
  if (typeof q.id !== 'string' || !q.id.trim()) throw new Error(`Missing id at index ${i}.`);
  if (ids.has(q.id)) throw new Error(`Duplicate question id: ${q.id}`);
  ids.add(q.id);
  if (typeof q.question !== 'string' || !q.question.trim()) throw new Error(`Missing question text at index ${i}.`);
  if (texts.has(q.question.trim())) throw new Error(`Duplicate question text at index ${i}.`);
  texts.add(q.question.trim());
  if (!Array.isArray(q.options) || q.options.length < 2 || q.options.some(x => typeof x !== 'string' || !x.trim())) {
    throw new Error(`Invalid options at index ${i}.`);
  }
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) {
    throw new Error(`Invalid answer index at index ${i}.`);
  }
}
console.log(`Server question bank OK: ${questions.length} unique questions; both JSON files match.`);

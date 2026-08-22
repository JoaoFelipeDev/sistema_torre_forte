// Teste manual do parser de Cartão CNPJ contra um PDF real.
// Uso: node scripts/test-cnpj-pdf.mjs "caminho/para/cartao.pdf"
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const path = process.argv[2];
if (!path) {
  console.error('Informe o caminho do PDF.');
  process.exit(1);
}

const pdfjsPath = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
const pdfjs = await import(pathToFileURL(pdfjsPath).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

function onlyDigits(v) { return v.replace(/\D/g, ''); }
function isValidCnpj(value) {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const calc = (base, factors) => {
    const sum = factors.reduce((acc, f, i) => acc + Number(base[i]) * f, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return calc(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(cnpj[12])
    && calc(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(cnpj[13]);
}

const data = new Uint8Array(readFileSync(path));
const doc = await pdfjs.getDocument({ data }).promise;

const lines = [];
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const content = await page.getTextContent();
  let current = '';
  let lastY = null;
  for (const item of content.items) {
    if (!('str' in item)) continue;
    const y = item.transform?.[5] ?? null;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && current.trim()) {
      lines.push(current.trim());
      current = '';
    }
    current += (current && !current.endsWith(' ') ? ' ' : '') + item.str;
    lastY = y;
  }
  if (current.trim()) lines.push(current.trim());
}
await doc.destroy();

console.log('=== LINHAS EXTRAÍDAS ===');
lines.forEach((l, i) => console.log(`${String(i).padStart(3)}| ${l}`));

const fullText = lines.join('\n');
const cnpjMatch = fullText.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
console.log('\n=== CNPJ ===');
console.log(cnpjMatch?.[0] ?? 'NÃO ENCONTRADO', cnpjMatch ? `(válido: ${isValidCnpj(cnpjMatch[0])})` : '');

// Roda o parser real (compilado com esbuild para scripts/.tmp)
import { execSync } from 'node:child_process';
execSync(
  'npx esbuild src/lib/cnpj-card-parse.ts --bundle --format=esm --outfile=scripts/.tmp-cnpj-card-parse.mjs',
  { cwd: process.cwd(), stdio: 'inherit' },
);
const { parseCnpjCardLines } = await import('./.tmp-cnpj-card-parse.mjs');
const result = parseCnpjCardLines(lines);
console.log('\n=== RESULTADO DO PARSER ===');
console.log(JSON.stringify(result.company, null, 2));

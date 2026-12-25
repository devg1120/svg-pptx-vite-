import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { writeConversion } from 'svg-pptx-kit';

const source = await readFile(new URL('./schematic.svg', import.meta.url), 'utf8');
const result = await writeConversion(source, './artifacts/example', {
  title: 'SVG to editable PowerPoint',
  fonts: [{ family: 'NanumGothic', path: fileURLToPath(new URL('./fonts/NanumGothic-Regular.ttf', import.meta.url)),
    sha256: '76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31' }],
});
console.log(result.paths);

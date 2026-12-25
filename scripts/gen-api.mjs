import fs from 'node:fs/promises';
import path from 'node:path';

const contractPath = path.resolve('..', 'contracts', 'openapi.yaml');
const outputPath = path.resolve('src', 'api', 'types.gen.ts');
let contractExists = true;

try {
  await fs.access(contractPath);
} catch {
  contractExists = false;
  console.error(
    `API type generation is blocked: ${contractPath} was not found. Add the shared OpenAPI contract first.`
  );
  process.exitCode = 1;
}

if (contractExists) {
  const { default: openapiTS, astToString } = await import('openapi-typescript');
  const types = await openapiTS(contractPath);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, astToString(types));
  console.log(`Generated ${outputPath}`);
}

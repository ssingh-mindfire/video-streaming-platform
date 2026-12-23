import path from 'node:path';
import swaggerUi from 'swagger-ui-express';
import SwaggerParser from '@apidevtools/swagger-parser';

const swaggerDocumentPath = path.resolve(process.cwd(), 'src/docs/swagger.yaml');

export async function getSwaggerDocument() {
  return SwaggerParser.bundle(swaggerDocumentPath);
}

export { swaggerUi };

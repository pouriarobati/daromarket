import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3';
import type { BackendConfig } from '../config/environment.js';
export function createStorage(config: BackendConfig['storage']) {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
    maxAttempts: 1,
    requestHandler: { connectionTimeout: 2000, requestTimeout: 3000 },
  });
  return {
    client,
    checkConnectivity: async () => {
      await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
    },
    close: () => client.destroy(),
  };
}

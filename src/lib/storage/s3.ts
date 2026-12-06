import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";

let client: S3Client | undefined;

function storage() {
  const { AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION, NEON_STORAGE_BUCKET } = process.env;
  if (!AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_ENDPOINT_URL_S3 || !AWS_REGION || !NEON_STORAGE_BUCKET) {
    throw new Error("Neon Object Storage credentials, endpoint, region and NEON_STORAGE_BUCKET are required.");
  }
  client ??= new S3Client({
    region: AWS_REGION,
    endpoint: AWS_ENDPOINT_URL_S3,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: { accessKeyId: AWS_ACCESS_KEY_ID, secretAccessKey: AWS_SECRET_ACCESS_KEY }
  });
  return { client, bucket: NEON_STORAGE_BUCKET };
}

export async function putPrivateObject(key: string, body: Buffer, contentType: string) {
  const { client: s3, bucket } = storage();
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: "private, no-store"
  }));
}

export async function getPrivateObject(key: string) {
  const { client: s3, bucket } = storage();
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!result.Body) throw new Error("Private object storage returned an empty object.");
  return {
    body: Buffer.from(await result.Body.transformToByteArray()),
    contentType: result.ContentType ?? "application/octet-stream"
  };
}

export async function deletePrivateObject(key: string) {
  const { client: s3, bucket } = storage();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function deletePrivatePrefix(prefix: string) {
  const { client: s3, bucket } = storage();
  let continuationToken: string | undefined;
  do {
    const page = await s3.send(new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix,
      ContinuationToken: continuationToken
    }));
    await Promise.all((page.Contents ?? []).flatMap((object) =>
      object.Key ? [s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: object.Key }))] : []
    ));
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
}

/**
 * Response from Shubox API signature endpoint
 */
export interface SignatureResponse {
  aws_endpoint: string;
  key: string;
  policy: string;
  success_action_status: string;
  acl: string;
  'x-amz-credential': string;
  'x-amz-algorithm': string;
  'x-amz-date': string;
  'x-amz-signature': string;
  error?: string;
  [key: string]: string | undefined;
}

/**
 * Extra parameters to send with upload
 */
export type ExtraParams = Record<string, string | number | boolean>;

export type UploadStatus = 'queued' | 'uploading' | 'success' | 'error' | 'canceled';

/** A File being uploaded, with what Shubox learns about it along the way. */
export type UploadFile = File & {
  /** The key in the bucket. */
  s3?: string;
  s3url?: string;
  /** Pixels. Unset unless the file is an image the browser can decode. */
  width?: number;
  height?: number;
  status: UploadStatus;
  /** 0 to 1. */
  progress: number;
};

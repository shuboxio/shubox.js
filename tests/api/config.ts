import type { ApiConfig } from '../../src/shubox/api/post';

export const config = (over: Partial<ApiConfig> = {}): ApiConfig => ({
  signatureUrl: 'https://api.test/signatures',
  uploadUrl: 'https://api.test/uploads',
  key: 'k',
  version: '9.9.9',
  extraParams: {},
  timeout: 30000,
  retries: 3,
  ...over,
});

// Types for `require('shubox')`, which gives the class itself with the error
// classes attached, not the `default` and named exports of the ES module.
// `npm run test:package` checks this against what the ES module exports.
import type * as esm from '../dist/src/shubox.js' with { 'resolution-mode': 'import' };
import type * as errors from '../dist/src/shubox/errors/ShuboxError.js' with {
  'resolution-mode': 'import',
};

declare const Shubox: typeof esm.default & typeof errors;
type Shubox = esm.default;

declare namespace Shubox {
  export type NetworkError = errors.NetworkError;
  export type OfflineError = errors.OfflineError;
  export type ShuboxError = errors.ShuboxError;
  export type SignatureError = errors.SignatureError;
  export type TimeoutError = errors.TimeoutError;
  export type UploadError = errors.UploadError;
  export type ValidationError = errors.ValidationError;

  export type ExtraParams = esm.ExtraParams;
  export type ShuboxEventDetails = esm.ShuboxEventDetails;
  export type ShuboxEventMap = esm.ShuboxEventMap;
  export type ShuboxFileEventDetail = esm.ShuboxFileEventDetail;
  export type ShuboxUserOptions = esm.ShuboxUserOptions;
  export type UploadFile = esm.UploadFile;
  export type UploadStatus = esm.UploadStatus;
}

export = Shubox;

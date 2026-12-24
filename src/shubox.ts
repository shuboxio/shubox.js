import Shubox from './shubox/index.js';

export default Shubox;
export * from './shubox/errors/ShuboxError.js';
export type {
  ShuboxEventDetails,
  ShuboxEventMap,
  ShuboxFileEventDetail,
} from './shubox/core/events.js';
export type { ShuboxUserOptions } from './shubox/core/options.js';
export type { ExtraParams, UploadFile, UploadStatus } from './shubox/core/types.js';

import Shubox from './shubox/index';

export default Shubox;
export * from './shubox/errors/ShuboxError';
export type {
  ShuboxEventDetails,
  ShuboxEventMap,
  ShuboxFileEventDetail,
} from './shubox/core/events';
export type { ShuboxUserOptions } from './shubox/core/options';
export type { ExtraParams, UploadFile, UploadStatus } from './shubox/core/types';

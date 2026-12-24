// Entry for the script-tag (UMD) build. `window.Shubox` has to stay the class
// itself, so the error classes are attached to it instead of exported by name.
import Shubox from './shubox/index';
import * as errors from './shubox/errors/ShuboxError';

export default Object.assign(Shubox, errors);

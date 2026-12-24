// <textarea id="shubox--textarea"></textarea>
// <div id="shubox--click-to-upload">Attach files…</div>
import Shubox from '../../../src/shubox';

new Shubox('#shubox--textarea', {
  key: window.shuboxSandboxKey,
  clickable: '#shubox--click-to-upload',
  uploadingTemplate: '![Uploading {{name}}...]()\n',
  successTemplate: '![{{name}}]({{s3url}})\n',
  textBehavior: 'append',
});

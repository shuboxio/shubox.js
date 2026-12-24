// <textarea id="shubox--textarea--cursor"></textarea>
import Shubox from '../../../src/shubox';

new Shubox('#shubox--textarea--cursor', {
  key: window.shuboxSandboxKey,
  clickable: false,
  uploadingTemplate: '![Uploading {{name}}...]()',
  successTemplate: '![{{name}}]({{s3url}})',
  textBehavior: 'insertAtCursor',
});

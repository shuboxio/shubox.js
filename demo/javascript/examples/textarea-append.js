// <textarea id="shubox--textarea--append"></textarea>
import Shubox from '../../../src/shubox';

new Shubox('#shubox--textarea--append', {
  key: window.shuboxSandboxKey,
  clickable: false,
  uploadingTemplate: '![Uploading {{name}}...]()',
  successTemplate: '![{{name}}]({{s3url}})',
  textBehavior: 'append',
});

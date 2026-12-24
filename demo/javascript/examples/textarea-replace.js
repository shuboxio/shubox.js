// <textarea id="shubox--textarea--replace"></textarea>
import Shubox from '../../../src/shubox';

new Shubox('#shubox--textarea--replace', {
  key: window.shuboxSandboxKey,
  clickable: false,
  successTemplate: 'Replaced with: {{s3url}} ',
  textBehavior: 'replace', // the default
});

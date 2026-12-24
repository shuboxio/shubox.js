// <div id="avatar"></div>
import Shubox from '../../../src/shubox';

new Shubox('#avatar', { key: window.shuboxSandboxKey, maxFiles: 1 });

const avatar = document.getElementById('avatar');

avatar.addEventListener('shubox:success', ({ detail: { file } }) => {
  const img = new Image();
  img.onload = () => avatar.replaceChildren(img);
  img.src = file.s3url;
});

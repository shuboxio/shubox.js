import Shubox from '../../src/shubox';

const key = window.shuboxSandboxKey;

/** Runs `wire` with the element and a Shubox on it, if this page has the element. */
const demo = (selector, options, wire = () => {}) => {
  const el = document.querySelector(selector);
  if (!el) return;

  new Shubox(selector, { key, ...options });
  wire(el);
};

demo('#avatar', { maxFiles: 1 }, (el) => {
  el.addEventListener('shubox:success', ({ detail: { file } }) => {
    const img = new Image();
    img.onload = () => el.replaceChildren(img);
    img.src = file.s3url;
  });
});

demo('#shubox--multiple-files', {}, (el) => {
  const list = document.getElementById('shubox--multiple-files-list');
  const rows = new Map();
  // Rejected files are never `added`, so make rows as they are needed.
  const row = (file) => {
    if (!rows.has(file)) rows.set(file, list.appendChild(document.createElement('li')));
    return rows.get(file);
  };

  el.addEventListener('shubox:added', ({ detail: { file, cancel } }) => {
    row(file).textContent = `${file.name}: waiting (click to cancel)`;
    row(file).addEventListener('click', cancel);
  });
  el.addEventListener('shubox:progress', ({ detail: { file } }) => {
    row(file).textContent = `${file.name}: ${Math.round(file.progress * 100)}%`;
  });
  el.addEventListener('shubox:success', ({ detail: { file } }) => {
    const link = document.createElement('a');
    link.href = file.s3url;
    link.textContent = file.width ? `${file.name} (${file.width}×${file.height})` : file.name;
    row(file).replaceChildren(link);
  });
  el.addEventListener('shubox:error', ({ detail: { file, error } }) => {
    row(file).textContent = `${file.name}: ${error.message}`;
  });
  el.addEventListener('shubox:canceled', ({ detail: { file } }) => row(file).remove());
});

demo('#shubox--textarea', {
  clickable: '#shubox--click-to-upload',
  uploadingTemplate: '![Uploading {{name}}...]()\n',
  successTemplate: '![{{name}}]({{s3url}})\n',
  textBehavior: 'append',
});

demo('#shubox--textarea--cursor', {
  clickable: false,
  uploadingTemplate: '![Uploading {{name}}...]()',
  successTemplate: '![{{name}}]({{s3url}})',
  textBehavior: 'insertAtCursor',
});

demo('#shubox--textarea--append', {
  clickable: false,
  textBehavior: 'append',
  uploadingTemplate: '![Uploading {{name}}...]()',
  successTemplate: '![{{name}}]({{s3url}})',
});

demo('#shubox--textarea--replace', {
  clickable: false,
  successTemplate: 'Replaced with: {{s3url}} ',
});

demo('#avatar-events', { maxFiles: 1 }, (el) => {
  const events = document.getElementById('events');
  const log = (text) => {
    events.appendChild(document.createElement('li')).textContent = text;
  };
  const on = (name, describe) => {
    el.addEventListener(`shubox:${name}`, ({ detail }) => log(`${name}${describe(detail)}`));
  };
  const file = ({ file }) => ` ${file.name}`;

  on('added', file);
  on('sending', file);
  on('success', file);
  on('canceled', file);
  on('queuecomplete', () => '');
  on('error', ({ error }) => ` ${error.name}: ${error.message}`);
  on('timeout', ({ timeout }) => ` after ${timeout}ms`);
  on('retry:start', ({ maxRetries }) => ` (up to ${maxRetries})`);
  on('retry:attempt', ({ attempt, delay }) => ` ${attempt}, in ${delay}ms`);
  on('recovered', ({ attemptCount }) => ` on attempt ${attemptCount}`);
});

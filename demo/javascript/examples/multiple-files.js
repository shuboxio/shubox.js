// <div id="shubox--multiple-files"></div>
// <ul id="shubox--multiple-files-list"></ul>
import Shubox from '../../../src/shubox';

new Shubox('#shubox--multiple-files', { key: window.shuboxSandboxKey });

const target = document.getElementById('shubox--multiple-files');
const list = document.getElementById('shubox--multiple-files-list');
const rows = new Map();

// Rejected files are never `added`, so make rows as they are needed.
const row = (file) => {
  if (!rows.has(file)) rows.set(file, list.appendChild(document.createElement('li')));
  return rows.get(file);
};

target.addEventListener('shubox:added', ({ detail: { file, cancel } }) => {
  row(file).textContent = `${file.name}: waiting (click to cancel)`;
  row(file).addEventListener('click', cancel);
});

target.addEventListener('shubox:progress', ({ detail: { file } }) => {
  row(file).textContent = `${file.name}: ${Math.round(file.progress * 100)}%`;
});

target.addEventListener('shubox:success', ({ detail: { file } }) => {
  const link = document.createElement('a');
  link.href = file.s3url;
  link.textContent = file.width ? `${file.name} (${file.width}×${file.height})` : file.name;
  row(file).replaceChildren(link);
});

target.addEventListener('shubox:error', ({ detail: { file, error } }) => {
  row(file).textContent = `${file.name}: ${error.message}`;
});

target.addEventListener('shubox:canceled', ({ detail: { file } }) => row(file).remove());

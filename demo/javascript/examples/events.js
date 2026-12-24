// <div id="avatar-events"></div>
// <ul id="events"></ul>
import Shubox from '../../../src/shubox';

new Shubox('#avatar-events', { key: window.shuboxSandboxKey, maxFiles: 1 });

const target = document.getElementById('avatar-events');
const events = document.getElementById('events');

const on = (name, describe) => {
  target.addEventListener(`shubox:${name}`, ({ detail }) => {
    events.appendChild(document.createElement('li')).textContent = `${name}${describe(detail)}`;
  });
};
const fileName = ({ file }) => ` ${file.name}`;

on('added', fileName);
on('sending', fileName);
on('success', fileName);
on('canceled', fileName);
on('queuecomplete', () => '');
on('error', ({ error }) => ` ${error.name}: ${error.message}`);
on('timeout', ({ timeout }) => ` after ${timeout}ms`);
on('retry:start', ({ maxRetries }) => ` (up to ${maxRetries})`);
on('retry:attempt', ({ attempt, delay }) => ` ${attempt}, in ${delay}ms`);
on('recovered', ({ attemptCount }) => ` on attempt ${attemptCount}`);

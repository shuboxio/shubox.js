// A page marks where an example goes with `data-example="name"`. The file of that
// name in `examples/` is run and its source is shown, so the two cannot differ.
const examples = import.meta.glob('./examples/*.js');
const sources = import.meta.glob('./examples/*.js', { query: '?raw', import: 'default' });

for (const block of document.querySelectorAll('[data-example]')) {
  const path = `./examples/${block.dataset.example}.js`;

  examples[path]();
  sources[path]().then((source) => {
    // An app imports the package, not this repo's source.
    block.textContent = source.replace("'../../../src/shubox'", "'shubox'");
  });
}

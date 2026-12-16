// Every slash command, in one flat list.
module.exports = [
  require('./tocar'),
  ...require('./controles'),
  ...require('./fila'),
  require('./playlist'),
  require('./ranking'),
  require('./ajuda'),
];

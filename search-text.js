'use strict';

const searchText = require('./src/shared/search-text');

if (typeof window !== 'undefined') {
  window.AiluSearchText = searchText;
}
module.exports = searchText;

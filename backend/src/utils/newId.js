const { randomBytes } = require('crypto');

/** Date.now() alone collides when two requests land in the same millisecond. */
const newId = (prefix) => `${prefix}${Date.now()}${randomBytes(3).toString('hex')}`;

module.exports = { newId };

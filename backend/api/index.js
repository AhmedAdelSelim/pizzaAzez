/** Vercel entry point. vercel.json rewrites every path here. */
const { buildApp } = require('../src/app');

const app = buildApp();

module.exports = async (req, res) => {
    await app.ready();
    app.server.emit('request', req, res);
};

const connectDB = require('./config/db');
const config = require('./config');

/** Build the Fastify app. Shared by server.js (VPS) and api/index.js (Vercel). */
function buildApp() {
    const fastify = require('fastify')({ logger: true });

    // @fastify/cors v11 defaults `methods` to GET,HEAD,POST — without listing
    // the rest, every PUT/PATCH/DELETE from the web app dies at the preflight.
    fastify.register(require('@fastify/cors'), {
        origin: true,
        methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    });
    fastify.register(require('@fastify/jwt'), { secret: config.JWT_SECRET });
    fastify.register(require('./routes'));

    connectDB();
    return fastify;
}

module.exports = { buildApp };

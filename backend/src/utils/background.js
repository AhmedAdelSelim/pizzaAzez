/**
 * Let work outlive the response.
 *
 * A serverless instance can be frozen the moment its response is sent, which
 * drops anything still in flight. waitUntil keeps it alive; on a normal server
 * the process is always there and this only handles the rejection.
 */
function runInBackground(promise, label) {
    const safe = Promise.resolve(promise).catch((err) =>
        console.error(`[background] ${label} failed:`, err.message)
    );
    if (process.env.VERCEL) require('@vercel/functions').waitUntil(safe);
}

module.exports = { runInBackground };

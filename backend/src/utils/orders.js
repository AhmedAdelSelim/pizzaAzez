/**
 * Orders, most recent first. `created_at` has the time (migration 008); rows
 * from before it only have their day, and fall back to that.
 */
function newestFirst(orders) {
    const when = (o) => Date.parse(o.created_at || o.date) || 0;
    return [...orders].sort((a, b) => when(b) - when(a));
}

module.exports = { newestFirst };

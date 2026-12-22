/** Columns a client may set on its own user row. Everything else is dropped. */
const PROFILE_FIELDS = ['name', 'email', 'address', 'birthday', 'image', 'password', 'push_token'];
const REGISTER_FIELDS = ['name', 'phone', 'email', 'address', 'birthday', 'image', 'push_token'];

const pickFields = (source, fields) =>
    Object.fromEntries(
        fields.filter((f) => source?.[f] !== undefined).map((f) => [f, source[f]])
    );

module.exports = { pickFields, PROFILE_FIELDS, REGISTER_FIELDS };

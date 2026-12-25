// Pure: the API as an OpenAPI file, for no-code tools and AI agents. Change it together with src/modules/api.js.
import { lengthOf } from './knowledge.js';
const s = (description, more = {}) => ({ type: 'string', description, ...more });
const ok = (description, schema) => ({ description, content: { 'application/json': { schema } } }), ref = n => ({ $ref: `#/components/schemas/${n}` });
const no = codes => Object.fromEntries(codes.map(c => [c, ok({ 400: 'Something is missing or wrong', 401: 'Wrong key', 404: 'No such booking', 409: 'That time was just taken', 410: 'Already canceled', 429: 'Too many', 502: 'The invite could not be sent, nothing is booked', 503: 'Try again in a minute' }[c], ref('Error'))]));
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string' } };
const start = s('A start time from /slots, with its zone', { format: 'date-time' }), send = (schema, required = true) => ({ required, content: { 'application/json': { schema } } });
export const spec = env => { const { S } = env, minutes = { type: 'integer', enum: S.lengths, default: lengthOf(S) }; return {
  openapi: '3.1.0', info: { title: `Bookings with ${S.name}`, version: '1', description: `Read the open times and book a video call with ${S.name}.` }, servers: [{ url: `${env.BASE_URL}/api/v1` }], security: [{ key: [] }],
  paths: {
    '/slots': { get: { operationId: 'listOpenTimes', summary: 'The times that are open', parameters: [{ name: 'minutes', in: 'query', schema: minutes }, { name: 'tz', in: 'query', description: 'Zone for the labels, like America/New_York', schema: { type: 'string', default: 'UTC' } }],
      responses: { 200: ok('Open times', { type: 'object', properties: { minutes: { type: 'integer' }, tz: { type: 'string' }, slots: { type: 'array', items: { type: 'object', properties: { start: s('', { format: 'date-time' }), end: s('', { format: 'date-time' }), label: s('In the asked zone') } } } } }), ...no([400, 401, 503]) } } },
    '/bookings': {
      post: { operationId: 'bookCall', summary: 'Book a call; the guest is emailed the invite', requestBody: send({ type: 'object', required: ['start', 'tz', 'name', 'email'], properties: { start, minutes, tz: s("The guest's time zone, like America/New_York"), name: s('The guest'), email: s('Where the invite goes', { format: 'email' }), company: s(''), about: s('What they need'), ref: s('Your own id. The same ref never books twice'), via: s('Where they came from') } }),
        responses: { 200: ok('This ref was booked before', ref('Booking')), 201: ok('Booked', ref('Booking')), ...no([400, 401, 409, 429, 502, 503]) } },
      get: { operationId: 'listBookings', summary: 'What this key booked, newest first', parameters: ['ref', 'email'].map(name => ({ name, in: 'query', schema: { type: 'string' } })), responses: { 200: ok('Bookings', { type: 'object', properties: { bookings: { type: 'array', items: ref('Booking') } } }), ...no([401]) } } },
    '/bookings/{id}': { get: { operationId: 'getBooking', summary: 'One booking', parameters: [id], responses: { 200: ok('The booking', ref('Booking')), ...no([401, 404]) } } },
    '/bookings/{id}/move': { post: { operationId: 'moveCall', summary: 'Move it to another open time', parameters: [id], requestBody: send({ type: 'object', required: ['start'], properties: { start, tz: s("The guest's time zone, if it changed") } }), responses: { 200: ok('Moved', ref('Booking')), ...no([400, 401, 404, 409, 410, 429, 503]) } } },
    '/bookings/{id}/cancel': { post: { operationId: 'cancelCall', summary: 'Cancel it and tell the guest', parameters: [id], requestBody: send({ type: 'object', properties: { note: s('A line for the guest') } }, false), responses: { 200: ok('Canceled', ref('Booking')), ...no([400, 401, 404, 410]) } } },
  },
  components: { securitySchemes: { key: { type: 'http', scheme: 'bearer' } }, schemas: {
    Error: { type: 'object', properties: { error: { type: 'string' } } },
    Booking: { type: 'object', properties: { id: s(''), status: s('', { enum: ['booked', 'canceled'] }), start: s('', { format: 'date-time' }), end: s('', { format: 'date-time' }), tz: s(''), name: s(''), email: s(''), company: { type: ['string', 'null'] }, about: { type: ['string', 'null'] }, ref: { type: ['string', 'null'] }, meeting_url: s('The video room'), manage_url: s('Where the guest moves or cancels'), created_at: s('', { format: 'date-time' }) } } } },
}; };

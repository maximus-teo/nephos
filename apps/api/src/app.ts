import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { skyRoute } from './routes/sky.js';
import { eventsRoute } from './routes/events.js';
import { geocodeRoute } from './routes/geocode.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: false });

  skyRoute(app);
  eventsRoute(app);
  geocodeRoute(app);

  app.setErrorHandler((err: FastifyError, req, reply) => {
    req.log.error(err);
    const sc = err.statusCode;
    const status = typeof sc === 'number' && sc >= 400 ? sc : 500;
    reply.status(status).send({ error: err.message });
  });

  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ error: 'not found' });
  });

  return app;
}

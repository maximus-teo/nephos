import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { skyRoute } from './routes/sky.js';
import { eventsRoute } from './routes/events.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: false });

  skyRoute(app);
  eventsRoute(app);

  app.setErrorHandler((err: FastifyError, _req, reply) => {
    err.log?.(err);
    reply.status(err.statusCode ?? 500).send({ error: err.message });
  });

  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ error: 'not found' });
  });

  return app;
}

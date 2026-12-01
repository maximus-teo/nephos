import type { FastifyInstance } from 'fastify';
import { geocode } from '../lib/providers/geocoding.js';

export function geocodeRoute(app: FastifyInstance): void {
  app.get('/geocode', async (req, reply) => {
    const query = req.query as Record<string, unknown>;
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    if (!q) return reply.status(400).send({ error: 'q is required' });

    try {
      const results = await geocode(q);
      return { results };
    } catch (err) {
      req.log.error(err);
      return reply.status(502).send({ error: 'geocoding provider failed' });
    }
  });
}

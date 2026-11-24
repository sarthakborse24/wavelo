import { catalogFunction } from './catalog'
export default catalogFunction('musicbrainz')
export const config = {
  path: '/api/musicbrainz',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}

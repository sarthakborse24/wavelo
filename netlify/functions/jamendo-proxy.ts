import { catalogFunction } from './catalog'
export default catalogFunction('jamendo')
export const config = {
  path: '/api/jamendo',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}

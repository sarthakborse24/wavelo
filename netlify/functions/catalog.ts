import { handler } from '../lib/catalog'

export function catalogFunction(provider?: string) {
  return async (request: Request, context: { ip?: string }) => {
    const params = Object.fromEntries(new URL(request.url).searchParams)
    if (provider) params.provider = provider
    const { body, statusCode, headers } = await handler({
      httpMethod: request.method,
      queryStringParameters: params,
      headers: { 'x-nf-client-connection-ip': context.ip },
      requireSharedLimit: true,
    })
    return new Response(body, { status: statusCode, headers })
  }
}

export default catalogFunction()
export const config = {
  path: '/api/catalog',
  rateLimit: { windowLimit: 100, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}

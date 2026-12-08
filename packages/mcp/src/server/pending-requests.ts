import type {
  ServerContext,
  WebStandardStreamableHTTPServerTransport
} from '@modelcontextprotocol/server'

const REQUEST_CANCELLED = -32800

const EVENT_STREAM = 'text/event-stream'

/** A notification the SDK would drop in JSON response mode, such as a tool call's progress. */
export type StreamNotification = (
  request: Request | undefined,
  notification: { method: string; params?: Record<string, unknown> }
) => boolean

/**
 * The request as the SDK takes it: a client that accepts only JSON gets JSON, which the
 * transport always answers with, so it is let through the SDK's check for both media types.
 */
function acceptedBySDK(request: Request): Request {
  const accept = request.headers.get('accept') ?? ''
  if (request.method !== 'POST' || accept.includes(EVENT_STREAM)) return request
  if (!accept.includes('application/json')) return request
  const headers = new Headers(request.headers)
  headers.set('accept', `${accept}, ${EVENT_STREAM}`)
  return new Request(request, { headers })
}

function sseEvent(encoder: TextEncoder, message: unknown): Uint8Array {
  return encoder.encode(`event: message\ndata: ${JSON.stringify(message)}\n\n`)
}

/** Ends a stream with the call's JSON answer, each message as its own event. */
async function finishStream(
  answered: Promise<Response>,
  write: (message: unknown) => void
): Promise<void> {
  try {
    const text = await (await answered).text()
    if (!text) return
    const message: unknown = JSON.parse(text)
    for (const item of Array.isArray(message) ? message : [message]) write(item)
  } catch (error) {
    // A call the session dropped ends its stream without a result, as its JSON answer would.
    console.warn('MCP call ended without a result to stream', error)
  }
}

/**
 * In JSON response mode the SDK never settles the HTTP response of a request
 * that was cancelled or that was still running when the transport closed.
 * This tracks each POST so both cases can be answered.
 *
 * A call answers with plain JSON unless it reports progress first: then, for a client that
 * accepts an event stream, as the MCP Streamable HTTP transport lets a server choose, the
 * response becomes a stream that carries the progress notifications and ends with the result.
 */
export function createPendingRequests(transport: WebStandardStreamableHTTPServerTransport) {
  const waiting = new Map<Request, (response: Response) => void>()
  /** Requests whose client accepts a stream, and what switches each to one. */
  const streamable = new Map<
    Request,
    (notification: { method: string; params?: Record<string, unknown> }) => void
  >()
  let closed = false

  function settled(request: Request): Promise<Response> {
    if (closed) return Promise.resolve(sessionNotFound())
    return new Promise((resolve) => {
      waiting.set(request, resolve)
    })
  }

  async function handle(original: Request): Promise<Response> {
    const request = acceptedBySDK(original)
    const handling = transport.handleRequest(request)
    if (request.method !== 'POST') return handling
    const answered = Promise.race([handling, settled(request)]).finally(() =>
      waiting.delete(request)
    )
    if (!(original.headers.get('accept') ?? '').includes(EVENT_STREAM)) return answered
    // The answer goes as JSON unless a notification for the call comes first.
    const switched = new Promise<Response>((resolve) => {
      streamable.set(request, (first) => {
        streamable.delete(request)
        resolve(streamed(request, first, answered))
      })
    })
    try {
      return await Promise.race([answered, switched])
    } finally {
      streamable.delete(request)
    }
  }

  /** Requests now answering with a stream, and how to write to each. */
  const streams = new Map<Request, (message: unknown) => void>()

  function streamed(
    request: Request,
    first: { method: string; params?: Record<string, unknown> },
    answered: Promise<Response>
  ): Response {
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const write = (message: unknown) => controller.enqueue(sseEvent(encoder, message))
        streams.set(request, write)
        write({ jsonrpc: '2.0', ...first })
        void finishStream(answered, write).finally(() => {
          streams.delete(request)
          controller.close()
        })
      }
    })
    const headers = new Headers({ 'content-type': EVENT_STREAM, 'cache-control': 'no-cache' })
    if (transport.sessionId) headers.set('mcp-session-id', transport.sessionId)
    return new Response(body, { status: 200, headers })
  }

  /** Sends a notification about a call on its own response, switching it to a stream. */
  const notify: StreamNotification = (request, notification) => {
    if (!request) return false
    const write = streams.get(request)
    if (write) {
      write({ jsonrpc: '2.0', ...notification })
      return true
    }
    const start = streamable.get(request)
    if (!start) return false
    start(notification)
    return true
  }

  /** End a cancelled tool call's HTTP request without a JSON-RPC result. */
  async function releaseCancelled(context: ServerContext): Promise<void> {
    const request = context.http?.req
    const respond = request && waiting.get(request)
    if (!respond || !context.mcpReq.signal.aborted) return
    respond(new Response(null, { status: 202 }))
    // The SDK drops the cancelled result, so its stream bookkeeping waits for
    // a response that never comes. Send one to release it.
    await transport
      .send({
        jsonrpc: '2.0',
        id: context.mcpReq.id,
        error: { code: REQUEST_CANCELLED, message: 'Request cancelled' }
      })
      .catch(() => undefined)
  }

  function close() {
    closed = true
    for (const respond of waiting.values()) respond(sessionNotFound())
    waiting.clear()
  }

  return { close, handle, notify, releaseCancelled }
}

function sessionNotFound() {
  return Response.json({ error: 'MCP session not found' }, { status: 404 })
}

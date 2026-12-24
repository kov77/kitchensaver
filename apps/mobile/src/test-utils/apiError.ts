export function apiError(status: number, code: string, details?: object) {
  return {
    error: {
      code,
      message: 'Technical message',
      requestId: 'request-1',
      details,
    },
    response: new Response(null, { status }),
  } as never
}

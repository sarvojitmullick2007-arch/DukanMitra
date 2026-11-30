export class AppError extends Error {
  constructor(message, code, status = 400, details) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = status
    if (details !== undefined) this.details = details
  }
}

export function errorResponse(error) {
  if (error instanceof AppError) {
    return { status: error.status, body: { error: error.message, code: error.code } }
  }
  return null
}
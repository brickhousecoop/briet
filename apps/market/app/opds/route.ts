import { catalogResponse } from '../../lib/opds'

export const GET = (request: Request) => catalogResponse(request.url)

import { publicationResponse } from '../../../../lib/opds'

export const GET = async (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  publicationResponse((await params).id)

// Dummies for @repo/sanity-client's import-time guard; tests inject a client
// pointed at a fake Content Lake, so these never touch the network.
process.env.NEXT_PUBLIC_SANITY_PROJECTID ||= 'test-project'
process.env.NEXT_PUBLIC_SANITY_DATASET ||= 'test'
process.env.SANITY_VIEWER_TOKEN ||= 'test-token'
process.env.MARKET_URL ||= 'https://market.example'
process.env.OPDS_SITE_URL ||= 'https://opds.example'

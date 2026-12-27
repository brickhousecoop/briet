// Shared book-card GROQ projection. The index.tsx members projection keeps an
// inline copy with the same fields; apps/server has its own variant.
export const bookCardProjection = `{
    _id,
    title,
    cover,
    description,
    authors[]->{ name },
    publisher->{ name },
    price_usd,
  }`

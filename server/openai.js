const OPENAI_BASE = "https://api.openai.com/v1";

export class OpenAIApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = "OpenAIApiError";
    this.status = status;
    this.details = details;
  }
}

function buildQuery(params) {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;

    if (Array.isArray(value)) {
      for (const item of value) {
        search.append(key, String(item));
      }
    } else {
      search.set(key, String(value));
    }
  }

  return search.toString();
}

export async function fetchUsageEndpoint(path, params, apiKey) {
  const query = buildQuery(params);
  const url = `${OPENAI_BASE}${path}?${query}`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
  });

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new OpenAIApiError(
      body?.error?.message || `OpenAI API error (${response.status})`,
      response.status,
      body
    );
  }

  return body;
}

export async function fetchAllPages(path, params, apiKey) {
  const buckets = [];
  let page = undefined;

  do {
    const response = await fetchUsageEndpoint(
      path,
      { ...params, ...(page ? { page } : {}) },
      apiKey
    );

    buckets.push(...(response.data || []));
    page = response.has_more ? response.next_page : undefined;
  } while (page);

  return buckets;
}

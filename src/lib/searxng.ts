import axios from "axios";

export const searchSearxng = async (
  query: string,
  options: any = {}
) => {
  console.log("Searching:", query, options);

  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is missing from .env");
  }

  try {
    const response = await axios.post(
      "https://api.tavily.com/search",
      {
        query,

        search_depth: options.search_depth || "basic",

        max_results: options.max_results || 10,

        include_answer: false,

        ...(options.include_domains?.length && {
          include_domains: options.include_domains,
        }),
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    const results = Array.isArray(response.data?.results)
      ? response.data.results
      : [];

    console.log(`Tavily returned ${results.length} results`);

    return {
      results,
    };
  } catch (error: any) {
    console.error(
      "Tavily search error:",
      error.response?.data || error.message
    );

    return {
      results: [],
    };
  }
};
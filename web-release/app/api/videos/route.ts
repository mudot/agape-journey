import { env } from "cloudflare:workers";

type YoutubeItem = {
  id?: { videoId?: string };
  snippet?: { title?: string; channelTitle?: string; };
};

function reply(status: string, videos: unknown[] = [], maxAge = 0) {
  return Response.json({ status, videos }, {
    headers: { "Cache-Control": maxAge ? `private, max-age=${maxAge}` : "no-store" }
  });
}

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().replace(/\s+/g, " ");
  if (!q || q.length > 120 || !/\p{L}/u.test(q)) {
    return Response.json({ status: "invalid", videos: [] }, {status: 400});
  }
  const key = (env as { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY;
  if (!key) return reply("not_configured");

  // Credentials stay in the hosted worker. Only keyword text is sent to the
  // official YouTube search API; there is no scraping or pass-through proxy.
  const params = new URLSearchParams({
    key,
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    videoSyndicated: "true",
    maxResults: "6",
    relevanceLanguage: "pt",
    regionCode: "BR",
    safeSearch: "strict",
    q: q + " estudo bíblico reflexão"
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const res = await fetch("https://www.googleapis.com/youtube/v3/search?" + params.toString(), {
      signal: controller.signal
    });
    if (!res.ok) return reply("provider_unavailable");
    const data = await res.json() as { items?: YoutubeItem[] };
    const list = Array.isArray(data.items) ? data.items : [];
    const videos = list.flatMap((v) => {
      const id = v.id?.videoId;
      const title = v.snippet?.title;
      if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id) || typeof title !== "string") return [];
      return [{
        id, title: title.slice(0, 250),
        channel: String(v.snippet?.channelTitle || "YouTube").slice(0, 120),
        source: "live", platform: "youtube"
      }];
    });
    return reply(videos.length ? "ok" : "empty", videos, 600);
  } catch {
    return reply("provider_unavailable");
  } finally {
    clearTimeout(timer);
  }
}

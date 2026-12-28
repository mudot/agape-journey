declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    YOUTUBE_API_KEY?: string;
    OPENAI_API_KEY?: string;
    OPENAI_MODEL?: string;
    CLOUDFLARE_ACCOUNT_ID?: string;
    CLOUDFLARE_API_TOKEN?: string;
    AGAPE_EVAL_TOKEN?: string;
    AGAPE_CLOUDFLARE_FREE_CONFIRMED?: string;
    AGAPE_CLOUDFLARE_PRIVATE_APPROVED?: string;
    GEMINI_API_KEY?: string;
    GEMINI_MODEL?: string;
    GEMINI_DATA_MODE?: string;
    LITELLM_URL?: string;
    LITELLM_API_KEY?: string;
    LITELLM_PRIVATE_MODEL?: string;
    SPIRITUAL_SERVICE_URL?: string;
    SPIRITUAL_SERVICE_TOKEN?: string;
    LANGFUSE_URL?: string;
    LANGFUSE_PUBLIC_KEY?: string;
    LANGFUSE_SECRET_KEY?: string;
  }
}

export type Env = {
  ASSETS: Fetcher
  PHOTOS: R2Bucket
  DB: D1Database
  FIREBASE_PROJECT_ID: string
  FIREBASE_SERVICE_ACCOUNT_JSON: string
  TYPESENSE_API_KEY: string
  TYPESENSE_HOST?: string
  /** Prepended to every Typesense collection name (staging shares the server with production). */
  TYPESENSE_COLLECTION_PREFIX?: string
}

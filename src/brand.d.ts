// The build-time brand values vite.config.ts defines (src/brand.ts reads them).
interface ImportMetaEnv {
  readonly APP_VERSION: string;
  readonly VOIDMANAGER_GITHUB_REPO: string;
  readonly VOIDMANAGER_GITLAB_PROJECT: string;
  readonly VOIDMANAGER_DISCORD_INVITE: string;
  readonly VOIDMANAGER_DONATE_URL: string;
  readonly VOIDMANAGER_SPONSOR_URL: string;
  readonly VOIDMANAGER_EXTRAS_URL: string;
}

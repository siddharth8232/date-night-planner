import { DurableObject } from "cloudflare:workers";
import { codexConfig, expiresAt, refreshLogin } from "./codex.js";

const MARGIN_MS = 5 * 60_000; // refresh when the access token has 5 minutes or less left

export const keeperOf = (env) => env.KEEPER.get(env.KEEPER.idFromName("codex"));

// The one Codex login for the whole Worker (spec §8). A refresh spends the refresh token, so it runs
// inside blockConcurrencyWhile: a second check waits for the new pair instead of spending the old token
// again (refresh_token_reused would kill the login). The new pair is stored before anyone gets it.
export class KeeperDO extends DurableObject {
  async seed({ access_token, refresh_token, account_id }) {
    await this.ctx.storage.put("login", {
      access_token, refresh_token, account_id,
      expiresAt: expiresAt(access_token), lastRefreshAt: 0, lastError: "", dead: false,
    });
  }

  // For the owner: never the token values.
  async status() {
    const l = await this.ctx.storage.get("login");
    if (!l) return { loaded: false, expiresAt: 0, lastRefreshAt: 0, lastError: "" };
    return { loaded: !l.dead, expiresAt: l.expiresAt, lastRefreshAt: l.lastRefreshAt, lastError: l.lastError };
  }

  // { access_token, account_id } ready to use, or null when there is no working login.
  async token(force = false) {
    const fresh = (l) => !force && l.expiresAt - Date.now() > MARGIN_MS;
    const out = (l) => (l && !l.dead && l.expiresAt > Date.now() ? { access_token: l.access_token, account_id: l.account_id } : null);
    let login = await this.ctx.storage.get("login");
    if (!login || login.dead) return null;
    if (fresh(login)) return out(login);
    return this.ctx.blockConcurrencyWhile(async () => {
      login = await this.ctx.storage.get("login"); // a check that waited finds the pair the first one got
      if (!login || login.dead || fresh(login)) return out(login);
      try {
        login = { ...(await refreshLogin(login, codexConfig(this.env).authUrl)), lastRefreshAt: Date.now(), lastError: "" };
      } catch (e) {
        login = { ...login, lastError: String(e?.message || e).slice(0, 200), dead: Boolean(e?.dead) };
      }
      await this.ctx.storage.put("login", login);
      return out(login);
    });
  }
}

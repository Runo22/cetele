// Veri deposuna erişim. Gerçek uygulamada GitHub REST API, mock modda bellekteki sahte repo.

export interface TreeEntry {
  path: string;
  sha: string;
  type: "blob" | "tree" | "commit";
}

export type TreeResult = { notModified: true } | { notModified: false; entries: TreeEntry[]; etag: string | null };

export interface Repo {
  tree(etag: string | null): Promise<TreeResult>;
  blob(sha: string): Promise<Uint8Array>;
  /** Dosyanın taze hâli (çakışma sonrası). Yoksa null. */
  getFile(path: string): Promise<{ sha: string; text: string } | null>;
  /** sha null → yeni dosya. Çakışmada ConflictError. */
  putFile(path: string, text: string, sha: string | null, message: string): Promise<{ sha: string }>;
  deleteFile(path: string, sha: string, message: string): Promise<void>;
}

export class ConflictError extends Error {
  constructor() {
    super("Dosya başka bir yerde değişmiş");
    this.name = "ConflictError";
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** Token geçersiz ya da iptal edilmiş: uygulama kilitlenir. */
export class AuthError extends HttpError {
  constructor(status: number) {
    super(status, "Erişim reddedildi (token geçersiz ya da iptal edilmiş)");
    this.name = "AuthError";
  }
}

export const isNetworkError = (e: unknown) => e instanceof TypeError;

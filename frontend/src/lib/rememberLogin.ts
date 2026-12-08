/**
 * "Remember my password for today" on the sign-in page.
 *
 * The person ticks a box once; for the rest of THAT calendar day the sign-in page comes back with
 * the email and password already filled in (after a sign-out or a closed browser). From the next calendar day the saved copy is deleted when the page opens and
 * the person must type the credentials again, then tick the box again if they want it.
 *
 * Nothing here signs anybody in or keeps a session: the token is untouched.
 *
 * Where it lives: the password is encrypted (AES-GCM) with a key made by the browser as
 * NON-extractable and kept in IndexedDB; the encrypted text and the day are in `localStorage`. The
 * file on disk therefore holds no readable password. This is still a convenience on a computer that
 * is shared: anyone who can use this browser profile today can sign in as that person. Without Web
 * Crypto or storage the password is simply not remembered.
 */

const STORAGE_KEY = "remembered_login"
const DB_NAME = "eat-remember"
const STORE = "keys"
const KEY_ID = "login-key"

export type RememberedLogin = { email: string; password: string }

type Stored = { day: string; iv: string; data: string }

/** Today's date in the computer's own time zone, e.g. `2026-12-03`. */
export function todayKey(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

const toBase64 = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => {
  const raw = atob(text)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function readKey(): Promise<CryptoKey | null> {
  const db = await openDb()
  try {
    return await new Promise<CryptoKey | null>((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(KEY_ID)
      request.onsuccess = () => resolve((request.result as CryptoKey) ?? null)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

async function writeKey(key: CryptoKey): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite")
      tx.objectStore(STORE).put(key, KEY_ID)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function deleteKey(): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite")
      tx.objectStore(STORE).delete(KEY_ID)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Forget the saved email and password now (also removes the key). Never throws. */
export async function clearRemembered(): Promise<void> {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage blocked: nothing was saved.
  }
  try {
    await deleteKey()
  } catch {
    // No key or no IndexedDB: nothing to remove.
  }
}

/** Save the email and password for the rest of today. Returns false when it could not be saved. */
export async function saveRemembered(
  login: RememberedLogin,
  now: Date = new Date(),
): Promise<boolean> {
  try {
    const key = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    )
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(login)),
    )
    await writeKey(key)
    const stored: Stored = {
      day: todayKey(now),
      iv: toBase64(iv),
      data: toBase64(new Uint8Array(encrypted)),
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
    return true
  } catch {
    await clearRemembered()
    return false
  }
}

/**
 * The email and password saved earlier TODAY, or null. A copy from an earlier day (or one that
 * cannot be read) is deleted on the spot.
 */
export async function loadRemembered(
  now: Date = new Date(),
): Promise<RememberedLogin | null> {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const stored = JSON.parse(raw) as Stored
    if (stored.day !== todayKey(now)) {
      await clearRemembered()
      return null
    }
    const key = await readKey()
    if (!key) {
      await clearRemembered()
      return null
    }
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(stored.iv) },
      key,
      fromBase64(stored.data),
    )
    const parsed = JSON.parse(
      new TextDecoder().decode(plain),
    ) as RememberedLogin
    if (typeof parsed.email !== "string" || typeof parsed.password !== "string")
      throw new Error("bad shape")
    return parsed
  } catch {
    await clearRemembered()
    return null
  }
}

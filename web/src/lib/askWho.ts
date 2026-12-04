// When to ask "Who's using this phone?". Kept for this visit (browser tab):
// - "signin": just signed in. Ask, even if the device knows who.
// - "1": asked already. Don't ask again this visit, even after Skip.
// - not set: ask only if the device doesn't know who's using it.
const KEY = "repairCafe.askedWho";

const read = () => {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const write = (value: string) => {
  try {
    sessionStorage.setItem(KEY, value);
  } catch {
    // ignore
  }
};

export function shouldAskWho(me: string): boolean {
  const state = read();
  if (state === "1") return false;
  if (state === "signin") return true;
  return !me;
}

export const markAskedWho = () => write("1");

export const askWhoAfterSignIn = () => write("signin");

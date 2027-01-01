// src/talk/download.js
// What to say while the model downloads: how much has come, and how long is
// left at the rate it is arriving.

const WINDOW = 15_000; // ms of the download the rate is taken over, so it follows a connection that changes
const ENOUGH = 3_000; // ms of it to see before guessing

/** How long a download has left. `saw(loaded, now)` is told how much has come; times are in ms. */
export function eta() {
  let seen = []; // {loaded, now}, oldest first
  return {
    saw(loaded, now) { seen.push({ loaded, now }); },
    /** Seconds left, Infinity when nothing has come in the window, or null when it is too soon to say. */
    left(total, now) {
      const first = seen.findLastIndex((s) => s.now <= now - WINDOW); // the last from before the window: what had come by its start
      if (first > 0) seen = seen.slice(first);
      if (!seen.length || now - seen[0].now < ENOUGH) return null;
      const from = Math.max(seen[0].now, now - WINDOW);
      const came = seen.at(-1).loaded - seen[0].loaded;
      return came > 0 ? (total - seen.at(-1).loaded) / (came / (now - from)) / 1000 : Infinity;
    },
  };
}

const count = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** Seconds in words, no more exactly than such a guess is good for. */
export function duration(seconds) {
  const fives = Math.max(5, Math.ceil(seconds / 5) * 5);
  if (fives < 60) return count(fives, "second");
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return count(minutes, "minute");
  const hours = count(Math.floor(minutes / 60), "hour");
  return minutes % 60 ? `${hours} ${count(minutes % 60, "minute")}` : hours;
}

const gb = (bytes) => (bytes / 1e9).toFixed(2);

/**
 * Follow a download, `say`ing where it is once a second: by the clock and not as news of it comes, since a
 * download that stalls sends none. `end()` stops it.
 */
export function following(say) {
  const guess = eta();
  let at = null;
  let timer = null;
  const end = () => { clearInterval(timer); timer = null; };
  const tell = () => {
    const left = guess.left(at.total, performance.now());
    const rest = left === null ? "" : left === Infinity ? ", but nothing is arriving just now" : `, about ${duration(left)} left`;
    say(`Loading the model: ${gb(at.loaded)} of ${gb(at.total)} GB${rest}`);
  };
  return {
    end,
    progress({ loaded, total }) {
      at = { loaded, total };
      guess.saw(loaded, performance.now());
      if (loaded >= total) { end(); say("Starting the model…"); } else if (timer === null) { tell(); timer = setInterval(tell, 1000); }
    },
  };
}

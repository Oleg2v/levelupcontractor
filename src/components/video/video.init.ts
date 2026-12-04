/**
 * VideoFacade behavior (design spec 1.8, 7): the facade link becomes a button that loads the
 * player in place. Nothing is requested from YouTube before the click (no preconnect, no API
 * script): the click injects the youtube-nocookie embed, autoplaying from `start`, titled
 * "Play video: {word}", and moves focus to it. A modified click (new tab or window) still opens
 * the video on YouTube, as the link does without JS. One player at a time: starting a video puts
 * the one playing before it back to its facade (the /video/ library has dozens on one page).
 */

/** Puts the playing video back to its facade; null when none plays. */
let stopPlaying: (() => void) | null = null;

export function init(root: HTMLElement) {
  const link = root.querySelector<HTMLAnchorElement>('[data-video-play]');
  const id = root.dataset.video;
  if (!link || !id || root.dataset.videoReady) return;
  root.dataset.videoReady = '1';
  const start = Math.max(0, Math.floor(Number(root.dataset.start) || 0));
  const word = root.dataset.word || '';

  // From here on it plays in place: a button, no longer "opens in a new tab".
  link.setAttribute('role', 'button');
  root.querySelector('[data-video-tab]')?.remove();

  const play = () => {
    stopPlaying?.();
    const frame = document.createElement('iframe');
    const params = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0' });
    if (start) params.set('start', String(start));
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params}`;
    frame.title = `Play video: ${word}`;
    frame.className = 'video__frame';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    link.replaceWith(frame);
    root.classList.add('is-playing');
    stopPlaying = () => {
      frame.replaceWith(link);
      root.classList.remove('is-playing');
      stopPlaying = null;
    };
    frame.focus();
  };

  link.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    play();
  });
  // (a button answers Space too; Enter already clicks the link)
  link.addEventListener('keydown', (e) => {
    if (e.key !== ' ') return;
    e.preventDefault();
    play();
  });
}
